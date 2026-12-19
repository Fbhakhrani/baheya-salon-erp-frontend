"""The financial statements: profit and loss (with the period before), the balance sheet, the trial
balance (which must balance), an account's ledger opened from it and paged, and the VAT return."""
import asyncio
from playwright.async_api import async_playwright

from support import BASE, OUT, OWNER, PASSWORD, launch_options


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 1000}, timezone_id='Asia/Riyadh')
        errors = []
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '401' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(BASE + '/login'); await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        period = 'from=2025-01-01&to=2026-12-31'

        await pg.goto(f'{BASE}/accounting/reports?report=pl&{period}&compare=1'); await pg.wait_for_selector('table', timeout=30000)
        main = await pg.locator('main').inner_text()
        assert 'Gross profit' in main and 'Before' in main, 'profit and loss incomplete'
        print('profit and loss ok')

        await pg.goto(f'{BASE}/accounting/reports?report=bs&date=2026-12-31'); await pg.wait_for_selector('table', timeout=30000)
        assert await pg.locator('table').count() >= 2, 'balance sheet incomplete'
        print('balance sheet ok')

        await pg.goto(f'{BASE}/accounting/reports?report=tb&{period}'); await pg.wait_for_selector('table tbody tr', timeout=30000)
        main = await pg.locator('main').inner_text()
        assert 'not balance' not in main.lower(), 'trial balance does not balance'
        link = pg.locator('table tbody a').first
        await link.click(); await pg.wait_for_url(lambda u: 'report=ledger' in u, timeout=15000)
        await pg.wait_for_selector('table tbody tr', timeout=30000)
        print('ledger opened from the trial balance:', pg.url.split('?')[1][:60])
        nxt = pg.locator('button:not([disabled])', has=pg.locator('svg.lucide-chevron-right')).last
        if await nxt.count():
            first = await pg.locator('table tbody tr').nth(1).inner_text()
            await nxt.click(); await pg.wait_for_url(lambda u: 'page=2' in u, timeout=15000); await pg.wait_for_timeout(1500)
            assert await pg.locator('table tbody tr').nth(1).inner_text() != first, 'next page shows the same lines'
            print('ledger paged')

        await pg.goto(f'{BASE}/accounting/reports?report=vat&{period}'); await pg.wait_for_selector('table', timeout=30000)
        assert 'VAT' in await pg.locator('main').inner_text()
        print('vat return ok')
        await pg.screenshot(path=OUT + 'accounting-vat.png', full_page=True)
        assert not errors, errors
        print('ACCOUNTING REPORTS OK')
        await br.close()

asyncio.run(main())
