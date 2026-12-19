"""The bill and journal forms add up exactly: 33.33 at 15% VAT is 5.00, and 0.10 + 0.20 balances 0.30."""
import asyncio
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401
B = BASE


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 1000}, timezone_id='Asia/Riyadh')
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(B + '/login'); await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)

        # A new bill: two lines, 33.33 and 0.10 at 15%.
        await pg.goto(B + '/accounting/bills/new'); await pg.wait_for_timeout(2500)
        amounts = pg.locator('tbody input[inputmode=decimal], tbody input[type=number]')
        print('amount inputs', await amounts.count())
        await amounts.nth(0).fill('33.33'); await pg.wait_for_timeout(300)
        body = await pg.locator('main').inner_text()
        print('bill vat shown 5.00:', '5.00' in body, '| total 38.33:', '38.33' in body)
        assert '38.33' in body

        # A journal entry: 0.10 + 0.20 debit against 0.30 credit balances.
        await pg.goto(B + '/accounting/journals/new'); await pg.wait_for_timeout(2500)
        rows = pg.locator('tbody tr')
        print('journal rows', await rows.count())
        nums = lambda r: rows.nth(r).locator('input[inputmode=decimal], input[type=number]')
        await nums(0).nth(0).fill('0.10'); await nums(1).nth(0).fill('0.20')
        await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='Add a line').click(); await pg.wait_for_timeout(300)
        rows = pg.locator('tbody tr').filter(has=pg.locator('input'))
        await nums(2).nth(1).fill('0.30')
        await pg.wait_for_timeout(400)
        body = await pg.locator('main').inner_text()
        await pg.screenshot(path=OUT + 'journal_form.png', full_page=True)
        print('difference shown:', 'Difference' in body or 'difference' in body)
        foot = await pg.locator('tfoot').inner_text()
        print('foot', foot.replace('\n', ' | '))
        assert foot.count('0.30') == 2 and 'ifference' not in foot, 'a balanced entry shows a difference'
        assert not errors, errors
        print('MONEY FORMS OK')
        await br.close()

asyncio.run(main())
