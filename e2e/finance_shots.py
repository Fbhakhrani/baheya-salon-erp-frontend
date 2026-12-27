"""The remaining screenshots for finance report 1.3: pay-from list, payroll paid early, supplier balances, sales report, a non-owner's role."""
import asyncio, re
from playwright.async_api import async_playwright
from support import BASE, OUT, OWNER, PASSWORD, launch_options
from capacity import api


async def login(br, email):
    pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
    await pg.goto(BASE + '/login')
    await pg.fill('input[type=email]', email); await pg.fill('input[type=password]', PASSWORD)
    await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
    return pg


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await login(br, OWNER)
        shot = lambda n, full=False: pg.screenshot(path=f'{OUT}/fix_{n}.png', full_page=full)

        # 3: the pay-from list, opened out.
        bill = (await api(pg, 'GET', '/accounting/bills?search=QA-FIX'))['body']['data'][0]
        await pg.goto(BASE + f"/accounting/bills/{bill['id']}")
        await pg.get_by_role('button', name='Record a payment').click()
        sel = pg.get_by_role('dialog').locator('select').first
        await sel.evaluate("s => { s.size = s.options.length; s.style.height = 'auto' }")
        await pg.wait_for_timeout(400); await shot('03_pay_from_list')
        await pg.keyboard.press('Escape')

        # 7: a December payroll paid today (before 31 Dec).
        run = await api(pg, 'POST', '/payroll/runs', {'month': '2026-12', 'payment_date': '2026-12-27'})
        rid = run['body'].get('id')
        print('run', run['status'], str(run['body'])[:200])
        if rid:
            print('approve', (await api(pg, 'POST', f'/payroll/runs/{rid}/approve'))['status'])
            print('pay', (await api(pg, 'POST', f'/payroll/runs/{rid}/pay'))['status'])
        await pg.goto(BASE + '/accounting/journals?q=PAY-2026-12'); await pg.wait_for_timeout(2500); await shot('07_payroll_entries')
        acc = next(a for a in (await api(pg, 'GET', '/accounting/accounts'))['body']['data'] if a['key'] == 'salaries_payable')
        await pg.goto(BASE + f"/accounting/reports?report=ledger&account_id={acc['id']}&from=2026-12-01&to=2026-12-31")
        await pg.wait_for_timeout(3000); await shot('07_salaries_payable_ledger', True)

        # 11: supplier list and one supplier's ledger.
        await pg.goto(BASE + '/accounting/suppliers'); await pg.wait_for_timeout(2500); await shot('11_supplier_list')
        sup = next(s for s in (await api(pg, 'GET', '/accounting/suppliers?per_page=200'))['body']['data'] if float(s['balance']) < 0)
        pay = next(a for a in (await api(pg, 'GET', '/accounting/accounts'))['body']['data'] if a['key'] == 'payable')
        await pg.goto(BASE + f"/accounting/reports?report=ledger&account_id={pay['id']}&party_type=supplier&party_id={sup['id']}&from=2020-01-01&to=2026-12-31")
        await pg.wait_for_timeout(3000); await shot('11_supplier_ledger', True)
        print('supplier', sup['name_en'], sup['balance'])

        # 13: sales report with the top-ups and gift cards column.
        await pg.goto(BASE + '/reports'); await pg.wait_for_timeout(2500)
        await shot('13_sales_report', True)

        # 20: a cashier's dashboard.
        cashier = await login(br, 'cashier@baheya.local')
        await cashier.goto(BASE + '/'); await cashier.wait_for_timeout(2500)
        await cashier.screenshot(path=f'{OUT}/fix_20_cashier_dashboard.png')
        await br.close()

if __name__ == '__main__':
    asyncio.run(main())
