"""Every listing sorts: a click on a heading orders the rows by it (up, then down), on lists the
server pages as well as lists shown whole. Search lists have a "Created on" filter."""
import asyncio, re
from playwright.async_api import async_playwright

from support import BASE, OUT, OWNER, PASSWORD, launch_options

# Each list: its address, a heading to sort by, and whether the server sorts it (a request with sort=).
LISTS = [
    ('/accounting/suppliers', 'name', True),
    ('/accounting/bills', 'total', True),
    ('/accounting/journals', 'date', True),
    ('/accounting/transfers', 'amount', True),
    ('/purchasing/orders', 'total', True),
    ('/purchasing/payments', 'amount', True),
    ('/purchasing/payment-requests', 'amount', True),
    ('/inventory/custody', 'employee', True),
    ('/pos/shifts', 'opened_at', True),
    ('/users', 'name', True),
    ('/roles', 'name', False),
    ('/inventory/warehouses', 'code', False),
    ('/inventory/categories', 'name_en', False),
    ('/pos/cash-outs', 'amount', False),
    ('/people/leave', None, False),
    ('/people/loans', None, False),
]


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors, sorts = [], []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'status of (401|403|422)', m.text) else None)
        pg.on('request', lambda r: sorts.append(r.url) if 'sort=' in r.url and '/api/' in r.url else None)

        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)

        for url, heading, server in LISTS:
            await pg.goto(BASE + url)
            await pg.wait_for_selector('table thead', timeout=30000)
            await pg.wait_for_timeout(1200)
            head = pg.locator(f'thead button[data-by="{heading}"]').first if heading else pg.locator('thead th button').first
            label = (await head.inner_text()).strip()
            col = await head.evaluate("b => [...b.closest('tr').children].indexOf(b.closest('th'))")
            cells = lambda: pg.locator(f'tbody tr td:nth-child({col + 1})').all_inner_texts()
            sorts.clear()
            await head.click()
            await pg.wait_for_timeout(1500)
            up = [c.strip() for c in await cells()]
            assert await head.get_attribute('aria-pressed') == 'true' or await head.get_attribute('data-sort') or 'text-ink' in (await head.get_attribute('class') or ''), (url, 'heading not marked')
            await head.click()
            await pg.wait_for_timeout(1500)
            down = [c.strip() for c in await cells()]
            if server:
                assert any('sort=' in u for u in sorts), (url, 'no sort sent to the server')
            if len([c for c in up if c and c != '—']) > 1:
                assert up != down or len(set(up)) == 1, (url, 'the order did not change')
            print(f'{url:32} {label:18} rows {len(up):3}  first up: {up[0][:18] if up else "-":18} first down: {down[0][:18] if down else "-"}')

        # Search lists: a Created on filter.
        for url in ('/pos/invoices', '/bookings/all', '/inventory/products', '/staff'):
            await pg.goto(BASE + url)
            await pg.wait_for_selector('table', timeout=30000)
            await pg.get_by_role('button', name='Toggle search panel').click()
            await pg.wait_for_timeout(500)
            assert await pg.get_by_text('Created on', exact=True).count() >= 1, (url, 'no Created on filter')
            await pg.get_by_role('button', name='Toggle search panel').click()
        print('created-on filter on search lists')

        assert not errors, errors
        print('SORTING FLOW OK')
        await br.close()

asyncio.run(main())
