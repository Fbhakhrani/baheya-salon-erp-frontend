"""Currencies page, an order in dollars, and its receipt."""
import asyncio, re
from playwright.async_api import async_playwright
from support import BASE, OUT, OWNER, PASSWORD, launch_options

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        await pg.goto(BASE + '/accounting/currencies'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{OUT}/cur_1_settings.png', full_page=True)
        # Switch CNY on, rate 0.5200
        row = pg.locator('tr', has_text='CNY')
        if await row.get_by_role('button', name='Switch on').count():
            await row.get_by_role('button', name='Switch on').click(); await pg.wait_for_timeout(1200)
        await pg.goto(BASE + '/purchasing/orders/new'); await pg.wait_for_timeout(2500)
        await pg.get_by_label('Currency').select_option('USD'); await pg.wait_for_timeout(500)
        rate = await pg.get_by_label('Rate (SAR per 1 USD)').input_value()
        await pg.get_by_label('Rate (SAR per 1 USD)').fill('3.70')
        await pg.screenshot(path=f'{OUT}/cur_2_order.png', full_page=True)
        print('default USD rate on order:', rate)
        await pg.goto(BASE + '/accounting/bills/new'); await pg.wait_for_timeout(2500)
        await pg.get_by_label('Currency').select_option('USD'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f'{OUT}/cur_3_bill.png', full_page=True)
        await pg.goto(BASE + '/purchasing/payments/new'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{OUT}/cur_4_payment.png', full_page=True)
        print('ERRORS', errs)
        await br.close()
asyncio.run(main())
