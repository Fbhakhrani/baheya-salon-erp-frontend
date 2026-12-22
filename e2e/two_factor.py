"""Two-step sign-in with Google Authenticator: the owner requires it for a user; at her next
sign-in the password opens the QR code, the app's code links it and shows recovery codes once;
after that every sign-in asks for the code. Wrong codes are refused. The owner can reset a lost
phone, and turning it off puts the user back on password only."""
import asyncio, base64, hashlib, hmac, os, re, struct, time
from playwright.async_api import async_playwright

from support import BASE, OUT, OWNER, PASSWORD, launch_options

USER = os.environ.get('E2E_TWO_FACTOR_USER', 'amal.cashier@baheya.local')


def totp(secret: str, at: float | None = None) -> str:
    key = base64.b32decode(secret + '=' * (-len(secret) % 8))
    step = int((at or time.time()) // 30)
    digest = hmac.new(key, struct.pack('>Q', step), hashlib.sha1).digest()
    offset = digest[19] & 0x0F
    value = struct.unpack('>I', digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(value % 1_000_000).zfill(6)


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        errors = []

        async def page():
            ctx = await br.new_context(viewport={'width': 1280, 'height': 860}, locale='en-GB', timezone_id='Asia/Riyadh')
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'status of (401|422)', m.text) else None)
            return pg

        async def sign_in(pg, email):
            await pg.goto(BASE + '/login')
            await pg.fill('input[type=email]', email)
            await pg.fill('input[type=password]', PASSWORD)
            await pg.click('button[type=submit]')

        async def api(pg, method, path, body=None):
            return await pg.evaluate("""async([m,u,b])=>{const x=decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/)||[])[1]||'');
              const r=await fetch('/api/v1/'+u,{method:m,headers:{Accept:'application/json','Content-Type':'application/json','X-XSRF-TOKEN':x},body:b?JSON.stringify(b):undefined});
              return {status:r.status, body: await r.json().catch(()=>null)}}""", [method, path, body])

        owner = await page()
        await sign_in(owner, OWNER)
        await owner.wait_for_url(lambda u: '/login' not in u)
        users = (await api(owner, 'GET', 'users?search=' + USER.split('@')[0]))['body']['data']
        amal = next(u for u in users if u['email'] == USER)

        # The owner turns it on from the user's page.
        await owner.goto(f"{BASE}/users/{amal['id']}")
        card = owner.locator('[data-test=user-two-factor]')
        await card.wait_for()
        box = card.locator('input[type=checkbox]')
        if not await box.is_checked():
            await box.check()
        await owner.get_by_role('button', name='Save', exact=True).click()
        await owner.wait_for_url(re.compile(r'/users$'))
        state = (await api(owner, 'GET', f"users/{amal['id']}"))['body']
        assert state['two_factor_required'] and not state['two_factor_linked'], state

        # Her first sign-in: QR code and key, no session yet.
        her = await page()
        await sign_in(her, USER)
        panel = her.locator('[data-test=two-factor]')
        await panel.wait_for()
        await her.locator('[data-test=two-factor-qr]').wait_for()
        secret = (await her.locator('[data-test=two-factor-secret]').inner_text()).strip()
        assert re.fullmatch(r'[A-Z2-7]{32}', secret), secret
        assert (await api(her, 'GET', 'auth/me'))['status'] == 401
        await her.screenshot(path=OUT + 'two-factor-setup.png')

        # A wrong code is refused on the spot.
        await her.locator('[data-test=two-factor-code] input, input[data-test=two-factor-code]').first.fill('000000')
        await her.get_by_role('button', name='Verify').click()
        await her.get_by_text('This code is not right').wait_for()

        # The right one links it and shows eight recovery codes, once.
        await her.locator('input[autocomplete=one-time-code]').fill(totp(secret))
        await her.get_by_role('button', name='Verify').click()
        await her.locator('[data-test=recovery-codes]').wait_for()
        codes = [c.strip() for c in await her.locator('[data-test=recovery-codes] li').all_inner_texts()]
        assert len(codes) == 8 and all(re.fullmatch(r'[A-Z2-9]{5}-[A-Z2-9]{5}', c) for c in codes), codes
        await her.screenshot(path=OUT + 'two-factor-recovery.png')
        await her.locator('[data-test=recovery-done]').click()
        await her.wait_for_url(lambda u: '/login' not in u)
        assert (await api(her, 'GET', 'auth/me'))['status'] == 200

        # Next sign-in asks for the code (the newest one: a code works once).
        await api(her, 'POST', 'auth/logout')
        await sign_in(her, USER)
        await her.get_by_text('Enter your code').wait_for()
        assert await her.locator('[data-test=two-factor-qr]').count() == 0
        wait = 30 - time.time() % 30 + 1
        await her.wait_for_timeout(int(wait * 1000))
        await her.locator('input[autocomplete=one-time-code]').fill(totp(secret))
        await her.get_by_role('button', name='Verify').click()
        await her.wait_for_url(lambda u: '/login' not in u)

        # A recovery code works instead of the phone, once.
        await api(her, 'POST', 'auth/logout')
        await sign_in(her, USER)
        await her.get_by_text('Enter your code').wait_for()
        await her.locator('input[autocomplete=one-time-code]').fill(codes[0].lower())
        await her.get_by_role('button', name='Verify').click()
        await her.wait_for_url(lambda u: '/login' not in u)

        # The owner sees it linked, resets the lost phone, then turns it off.
        await owner.goto(f"{BASE}/users/{amal['id']}")
        await owner.locator('[data-test=two-factor-status]').wait_for()
        assert 'App linked' in await owner.locator('[data-test=two-factor-status]').inner_text()
        assert '7 recovery codes left' in await card.inner_text()
        await owner.screenshot(path=OUT + 'two-factor-user.png')
        await owner.locator('[data-test=two-factor-reset]').click()
        await owner.get_by_text('Links the app at next sign-in').wait_for()
        await owner.locator('[data-test=user-two-factor] input[type=checkbox]').uncheck()
        await owner.get_by_role('button', name='Save', exact=True).click()
        await owner.wait_for_url(re.compile(r'/users$'))
        state = (await api(owner, 'GET', f"users/{amal['id']}"))['body']
        assert not state['two_factor_required'] and not state['two_factor_linked'], state

        # Password only again.
        await sign_in(her, USER)
        await her.wait_for_url(lambda u: '/login' not in u)

        assert not errors, errors
        print('two-factor: setup, code, recovery code, reset and off all work')
        await br.close()


asyncio.run(main())
