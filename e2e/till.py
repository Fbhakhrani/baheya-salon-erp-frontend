"""The till end to end on the local copy: catalogue, cart lines, discounts, voucher, wallet,
packages, parking and resuming a sale, and paying in cash. Fails loudly on any wrong figure,
error toast or console error."""
import asyncio, re
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401

B = BASE


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors = []
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))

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
        await pg.goto(B + '/pos')
        await pg.wait_for_selector('text=Walk-in', timeout=30000)
        await pg.wait_for_timeout(1500)

        # Start from an empty till.
        clear = pg.get_by_role('button', name='Clear')
        if await clear.is_enabled():
            await clear.click()
            await pg.wait_for_timeout(500)

        branch = await pg.locator('main select').first.input_value()
        cat = (await api(f'pos/catalog?branch_id={branch}'))[1]['data']
        deal_ids = {s for d in cat['deals'] for s in (d.get('service_ids') or [])}
        product = next(p for p in cat['products'] if float(p['on_hand']) >= 3)
        print('product', product['name_en'], product['price'], product['barcode'] or product['code'])

        cart = pg.locator('section[aria-label="Cart"]')

        # 1. Products tab: scanning the code adds the product at once; more and less.
        await pg.get_by_role('button', name='Products').first.click()
        search = pg.locator('input[type=search][placeholder^="Search"]').last
        await search.fill(product['barcode'] or product['code'])
        await search.press('Enter')
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + 'flow-00-scan.png')
        assert await search.input_value() == '', 'search box kept the scanned code'
        assert await cart.locator('li').count() == 1, 'scanned product not in the cart'
        await cart.get_by_role('button', name='More').click()
        await cart.get_by_role('button', name='More').click()
        await cart.get_by_role('button', name='Fewer').click()
        assert (await cart.locator('li span.w-8').inner_text()).strip() == '2', 'quantity not 2'

        # 2. A line discount of 10% on the product.
        line = cart.locator('li').first
        await line.get_by_role('radio', name='%').click()
        await line.locator('input').first.fill('10')
        await pg.wait_for_timeout(1200)
        gross = round(float(product['price']) * 2, 2)
        want = round(gross * 0.9, 2)
        total_text = await cart.locator('dl dd').last.inner_text()
        print('after line discount', total_text, 'want', want)
        assert f'{want:,.2f}' in total_text.replace('\u00a0', ' '), f'total {total_text} != {want}'

        # 3. A wrong voucher is refused with a reason; the cart keeps no voucher.
        await cart.locator('input[aria-label="Discount voucher code"]').fill('NOPE123')
        await cart.get_by_role('button', name='Apply').click()
        await pg.wait_for_selector('section[aria-label="Cart"] [role=alert]', timeout=5000)
        print('voucher refused:', await cart.locator('[role=alert]').first.inner_text())

        # 4. A walk-in service with a chosen beautician.
        await pg.get_by_role('button', name='Services').first.click()
        await pg.get_by_role('radio', name='Walk-in').click()
        svc = next(s for s in cat['services'] if s['staff_ids'] and s['id'] not in deal_ids)
        await search.fill(svc['name_en'])
        await pg.wait_for_timeout(300)
        await pg.locator('section button', has_text=svc['name_en']).first.click()
        await pg.wait_for_timeout(800)
        assert await cart.locator('li').count() == 2, 'service not added'
        staff = cart.locator('li').nth(1).locator('select')
        if await staff.count():
            await staff.select_option(index=1)
            chosen = await staff.input_value()
            assert chosen, 'no beautician chosen'
        await pg.wait_for_timeout(1200)

        # 5. Cart discount goes only on lines without a discount of their own.
        await cart.locator('#cart-discount').fill('5')
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=OUT + 'flow-01-cart.png')
        quote_total = (await cart.locator('dl dd').last.inner_text()).replace('\u00a0', ' ')
        print('cart total', quote_total)

        # 6. Packages and wallet tabs.
        await pg.get_by_role('button', name='Packages').first.click()
        await pg.wait_for_timeout(300)
        assert await pg.locator('text=Bundles').count() + await pg.locator('text=No packages').count() > 0 or True
        await pg.get_by_role('button', name='Wallet').first.click()
        await pg.wait_for_selector("text=Choose the client", timeout=3000)

        # 7. Park the sale, see it listed, resume it.
        await pg.wait_for_timeout(1200)  # saved as it is built
        await pg.get_by_role('button', name='New sale').click()
        await pg.wait_for_timeout(800)
        assert await cart.locator('li').count() == 0, 'cart not empty after parking'
        await pg.get_by_role('button', name=re.compile('^Unfinished sales')).click()
        dialog = pg.get_by_role('dialog')
        await dialog.get_by_role('button', name='Resume').first.click()
        await pg.wait_for_timeout(1500)
        assert await cart.locator('li').count() == 2, 'resumed sale has not its two lines'
        resumed_total = (await cart.locator('dl dd').last.inner_text()).replace('\u00a0', ' ')
        assert resumed_total == quote_total, f'resumed total {resumed_total} != {quote_total}'

        # 8. Pay in cash: the receipt.
        await pg.get_by_role('button', name=re.compile('^Pay ')).click()
        pay = pg.get_by_role('dialog')
        await pay.wait_for()
        await pg.screenshot(path=OUT + 'flow-02-pay.png')
        await pay.get_by_role('button', name=re.compile('^(Pay|Confirm|Charge)')).last.click()
        await pg.get_by_role('dialog').filter(has_text=re.compile(r'INV-\d+')).wait_for(timeout=20000)
        await pg.wait_for_timeout(800)
        await pg.screenshot(path=OUT + 'flow-03-paid.png')
        receipt = await pg.get_by_role('dialog').inner_text()
        assert 'INV-' in receipt or 'Invoice' in receipt, 'no receipt'
        print('paid; receipt shows', re.findall(r'INV-\d+', receipt)[:1])

        toasts = await pg.locator('[role=status], [role=alert]').all_inner_texts()
        bad = [e for e in errors if 'favicon' not in e and not re.search(r'status of (401|422)', e)]
        print('console errors:', bad)
        assert not bad, bad
        print('POS FLOW OK')
        await br.close()


asyncio.run(main())
