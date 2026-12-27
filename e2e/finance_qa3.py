"""Finance QA 1.3: December profit on the overview vs the P&L with an expense dated 31 Dec (6)."""
import asyncio
from playwright.async_api import async_playwright
from support import BASE, OUT, OWNER, PASSWORD, launch_options
from capacity import api

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        accts = {a['code']: a['id'] for a in (await api(pg, 'GET', '/accounting/accounts'))['body'].get('data', [])} if False else None
        r = await api(pg, 'GET', '/accounting/accounts')
        data = r['body'] if isinstance(r['body'], list) else r['body'].get('data', [])
        ids = {a['code']: a['id'] for a in data}
        je = await api(pg, 'POST', '/accounting/journals', {'date': '2026-12-31', 'memo': 'QA-LOCAL December salaries (dated 31 Dec)',
            'lines': [{'account_id': ids['6100'] if '6100' in ids else ids['6400'], 'debit': 10000}, {'account_id': ids['2300'], 'credit': 10000}]})
        print('posted', je['status'], je['body'].get('code'))
        ov = [m for m in (await api(pg, 'GET', '/accounting/overview'))['body']['months'] if m['month'] == '2026-12'][0]
        await pg.goto(BASE + '/accounting'); await pg.wait_for_timeout(2500); await pg.screenshot(path=f'{OUT}/qa_06_overview.png', full_page=True)
        await pg.goto(BASE + '/accounting/reports?report=pl'); await pg.wait_for_timeout(3000); await pg.screenshot(path=f'{OUT}/qa_06_pl.png', full_page=True)
        pl = (await api(pg, 'GET', '/accounting/reports/profit-loss'))['body']
        print('6 overview December profit:', ov['profit'], '| P&L screen (default period):', pl.get('profit'), pl.get('from'), '→', pl.get('to'))
        await br.close()

asyncio.run(main())
