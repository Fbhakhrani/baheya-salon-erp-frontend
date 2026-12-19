"""The sales reports on the local copy: every tab, presets, filters, drilling down, CSV. Fails on any
error toast, console error or a report that does not load."""
import asyncio, sys
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401

B = BASE
LANG = sys.argv[1] if len(sys.argv) > 1 else 'en'


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh', accept_downloads=True)
        errors = []
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '401' not in m.text and '422' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(B + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)
        if LANG == 'ar':
            await pg.evaluate("localStorage.setItem('locale','ar')")
        await pg.goto(B + '/reports')
        await pg.wait_for_selector('table tbody tr', timeout=30000)
        await pg.wait_for_timeout(1500)

        async def rows():
            await pg.wait_for_function("!document.querySelector('table tbody td[colspan]') || document.querySelector('table tbody td[colspan]').textContent.trim() !== '…'", timeout=30000)
            return await pg.locator('table tbody tr').count()

        selects = pg.locator('select')
        # Period presets: last year should have data on the seeded copy.
        await selects.nth(0).select_option('last_year')
        n = await rows()
        frm = await pg.locator('input[type=date]').nth(0).input_value()
        assert frm.endswith('-01-01'), frm
        print('last_year rows', n, 'from', frm)
        # Grouping by month, then drilling into a month opens the invoices of that month.
        await pg.locator('select').filter(has=pg.locator('option[value=cashier]')).select_option('month')
        n = await rows(); print('by month', n)
        first = pg.locator('table tbody tr').first
        await first.click()
        await pg.wait_for_timeout(1500); n = await rows()
        frm2 = await pg.locator('input[type=date]').nth(0).input_value()
        to2 = await pg.locator('input[type=date]').nth(1).input_value()
        print('drill to invoices', n, frm2, to2)
        assert frm2[:7] == to2[:7], (frm2, to2)
        # Every tab loads, and the filters card opens with the filters of that tab.
        tabs = pg.locator('nav[role=tablist] button, nav button')
        tc = await tabs.count()
        for i in range(tc):
            await tabs.nth(i).click(); await pg.wait_for_timeout(800)
            n = await rows()
            heads = await pg.locator('table thead th').count()
            print('tab', i, (await tabs.nth(i).inner_text()).strip(), 'rows', n, 'cols', heads)
            assert heads > 1
        # Filters: open, pick a kind, count shows, clear.
        await tabs.nth(0).click(); await pg.wait_for_timeout(800)
        btn = pg.locator('button[aria-expanded]', has=pg.locator('svg.lucide-sliders-horizontal'))
        await btn.click(); await pg.wait_for_timeout(500)
        pickers = await pg.locator('input[type=search], input[role=combobox]').count()
        print('filter inputs', pickers)
        await pg.locator('select').filter(has=pg.locator('option[value=credit_note]')).select_option('credit_note')
        await pg.wait_for_timeout(800); await rows()
        badge = await btn.inner_text()
        print('filters button', badge.replace('\n', ' '))
        assert '1' in badge
        await pg.locator('button', has=pg.locator('svg.lucide-x')).first.click(); await pg.wait_for_timeout(800); await rows()
        assert '1' not in await btn.inner_text()
        # Staff tab: the commission help shows and a row drills into commission.
        for i in range(tc):
            label = (await tabs.nth(i).inner_text()).strip()
            if label in ('Staff', 'الموظفون', 'الموظفات'):
                await tabs.nth(i).click(); await pg.wait_for_timeout(1000); await rows()
                assert await pg.locator('ul.list-disc li').count() >= 8
                if await pg.locator('table tbody tr td:not([colspan])').count():
                    await pg.locator('table tbody tr').first.click(); await pg.wait_for_timeout(1500); await rows()
                    print('commission drill rows', await pg.locator('table tbody tr').count())
        # CSV
        async with pg.expect_download() as dl:
            await pg.locator('button', has=pg.locator('svg.lucide-download')).click()
        print('csv', (await dl.value).suggested_filename)
        await pg.screenshot(path=OUT + 'reports_' + LANG + '.png')
        toasts = await pg.locator('[role=alert]').all_inner_texts()
        assert not [t for t in toasts if 'wrong' in t.lower()], toasts
        assert not errors, errors
        print('REPORTS FLOW OK')
        await br.close()

asyncio.run(main())
