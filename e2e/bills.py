"""A supplier bill paid from its own page: post a bill, record part of it paid from the bank, see the
balance fall by exactly that, then take the payment back and see the balance return."""
import asyncio
import time
from playwright.async_api import async_playwright

from support import API, BASE, OUT, OWNER, PASSWORD, launch_options


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 1000}, timezone_id='Asia/Riyadh')
        errors = []
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '401' not in m.text and '422' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(BASE + '/login'); await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        api = lambda m, u, b=None: pg.evaluate(API, [m, u, b])

        # A posted bill of 100.00 + 15% VAT.
        supplier = (await api('POST', '/accounting/suppliers', {'name_en': f'QA Bills {int(time.time())}', 'payment_days': 30}))['body']
        accounts = (await api('GET', '/accounting/accounts'))['body']
        accounts = accounts.get('data', accounts)
        expense = next(a for a in accounts if a['type'] == 'expense' and not a.get('is_group'))
        today = time.strftime('%Y-%m-%d')
        made = await api('POST', '/accounting/bills', {
            'supplier_id': supplier['id'], 'bill_date': today, 'post': True,
            'lines': [{'account_id': expense['id'], 'amount': 100, 'vat_rate': 15}],
        })
        assert made['status'] in (200, 201), made
        bill = made['body']
        assert bill['balance'] in ('115.00', 115, '115'), bill['balance']

        await pg.goto(f"{BASE}/accounting/bills/{bill['id']}"); await pg.wait_for_selector('h1', timeout=30000); await pg.wait_for_timeout(1200)
        await pg.get_by_role('button', name='Record a payment').first.click()
        dlg = pg.locator('[role=dialog]'); await dlg.wait_for()
        await dlg.locator('select').first.select_option(index=1)
        await dlg.get_by_label('Amount').fill('40.10')
        await dlg.get_by_role('button', name='Record a payment').click(); await pg.wait_for_timeout(1500)
        after = (await api('GET', f"/accounting/bills/{bill['id']}"))['body']
        print('balance after paying 40.10:', after['balance'])
        assert after['balance'] == '74.90', after['balance']
        assert await pg.get_by_text('40.10').count() >= 1, 'payment not listed'

        # Take it back.
        row = pg.locator('tr', has_text='40.10').first
        await row.locator('button').click(); await pg.wait_for_timeout(400)
        confirm = pg.locator('[role=dialog] button, [role=alertdialog] button').last
        if await confirm.count():
            await confirm.click()
        await pg.wait_for_timeout(1500)
        back = (await api('GET', f"/accounting/bills/{bill['id']}"))['body']
        print('balance after taking it back:', back['balance'])
        assert back['balance'] == '115.00', back['balance']
        await pg.screenshot(path=OUT + 'bill-paid-and-back.png', full_page=True)
        assert not errors, errors
        print('BILLS FLOW OK')
        await br.close()

asyncio.run(main())
