"""The branch form on the local copy: a branch's own VAT number and location are saved and put
back; the setup card's copy dialog opens; a new branch offers to copy from another."""
import asyncio, re
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401

B = BASE


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'status of (401|422)', m.text) else None)

        async def api(path, method='GET', body=None):
            return await pg.evaluate(
                """async([m,u,b])=>{const x=decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/)||[])[1]||'');
                const r=await fetch('/api/v1/'+u,{method:m,headers:{Accept:'application/json','Content-Type':'application/json','X-XSRF-TOKEN':x},body:b?JSON.stringify(b):undefined});
                return [r.status, await r.json().catch(()=>null)]}""",
                [method, path, body],
            )

        await pg.goto(B + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)
        branches = (await api('branches'))[1]
        branches = branches.get('data', branches)
        b = next(x for x in branches if x['is_active'])
        before = (await api(f'branches/{b["id"]}'))[1]
        before = before.get('data', before)
        print('branch', b['code'], 'vat', before.get('vat_number'), 'lat', before.get('latitude'))

        await pg.goto(B + f'/branches/{b["id"]}')
        await pg.wait_for_selector('#seller', timeout=30000)
        main = pg.locator('main')
        seller = main.locator('#seller')

        # The branch's own VAT number.
        await seller.locator('label', has_text="Branch's own").first.click()
        await seller.get_by_label('VAT number').fill('311111111100003')
        # Its location.
        await main.get_by_label('Latitude').fill('24.7136')
        await main.get_by_label('Longitude').fill('46.6753')
        assert await main.locator('a', has_text=re.compile('map', re.I)).count() == 1, 'no map link'
        await main.get_by_role('button', name=re.compile('^Save')).click()
        await pg.wait_for_selector('text=Branch saved', timeout=10000)
        after = (await api(f'branches/{b["id"]}'))[1]
        after = after.get('data', after)
        assert after['vat_number'] == '311111111100003', after['vat_number']
        assert abs(float(after['latitude']) - 24.7136) < 1e-6, after['latitude']
        print('own VAT and location saved')

        # Back to the company's VAT number and the old location.
        await pg.reload()
        await pg.wait_for_selector('#seller')
        await seller.locator('label', has_text='Same as the company').first.click() if await seller.locator('label', has_text='Same as the company').count() else await seller.locator('label').first.click()
        await main.get_by_label('Latitude').fill('' if before.get('latitude') is None else str(before['latitude']))
        await main.get_by_label('Longitude').fill('' if before.get('longitude') is None else str(before['longitude']))
        await main.get_by_role('button', name=re.compile('^Save')).click()
        await pg.wait_for_timeout(1500)
        back = (await api(f'branches/{b["id"]}'))[1]
        back = back.get('data', back)
        assert back['vat_number'] == before.get('vat_number'), back['vat_number']
        print('put back')

        # The setup card: copying from another branch opens and closes.
        copy = main.get_by_role('button', name='Copy services or staff from another branch')
        if await copy.count():
            await copy.click()
            dlg = pg.get_by_role('dialog')
            await dlg.wait_for()
            assert await dlg.locator('select').count() == 1
            await dlg.get_by_role('button', name='Cancel').click()
            print('copy dialog ok')

        # A new branch offers to copy from another.
        await pg.goto(B + '/branches/new')
        await pg.wait_for_selector('text=Copy from another branch', timeout=10000)
        print('new branch form ok')

        assert not errors, errors
        print('BRANCH FLOW OK')
        await br.close()


asyncio.run(main())
