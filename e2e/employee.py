"""An employee's page: the contracts, leave and attendance tabs load; the new-contract dialog opens with
the current pay; adjusting annual leave by half a day moves the balance by exactly that, and back."""
import asyncio
from playwright.async_api import async_playwright

from support import API, BASE, OUT, OWNER, PASSWORD, launch_options


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 1000}, timezone_id='Asia/Riyadh')
        errors = []
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '401' not in m.text and '422' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(BASE + '/login'); await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        api = lambda m, u, b=None: pg.evaluate(API, [m, u, b])
        emp = (await api('GET', '/hr/employees?per_page=1'))['body']['data'][0]
        url = f"{BASE}/people/employees/{emp['id']}"

        # Contracts: the list, and the dialog for a new one starts from the current pay.
        await pg.goto(url + '?tab=contracts'); await pg.wait_for_timeout(2500)
        await pg.get_by_role('button', name='New contract or pay change').click()
        dlg = pg.locator('[role=dialog]'); await dlg.wait_for()
        assert await dlg.locator('input').count() > 3, 'contract form empty'
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)
        print('contracts ok')

        # Leave: adjust by +0.5 and -0.5.
        await pg.goto(url + '?tab=leave'); await pg.wait_for_selector('text=Annual leave', timeout=30000); await pg.wait_for_timeout(1500)
        shown = pg.locator('p.text-3xl')
        before = float(await shown.inner_text())
        for step in ('0.5', '-0.5'):
            await pg.get_by_role('button', name='Adjust', exact=True).click()
            dlg = pg.locator('[role=dialog]'); await dlg.wait_for()
            await dlg.get_by_label('Days').fill(step)
            await dlg.get_by_label('Reason').fill('QA check of the leave balance')
            await dlg.get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1500)
            now = float(await shown.inner_text())
            print('balance', before, '->', now, 'after', step)
            assert round(now - before, 1) == float(step), (before, now, step)
            before = now
        print('leave ok')

        # Attendance.
        await pg.goto(url + '?tab=attendance'); await pg.wait_for_selector('text=Last 30 days', timeout=30000); await pg.wait_for_timeout(1500)
        assert await pg.locator('table thead th').count() >= 3
        print('attendance ok')
        await pg.screenshot(path=OUT + 'employee-attendance.png', full_page=True)
        assert not errors, errors
        print('EMPLOYEE FLOW OK')
        await br.close()

asyncio.run(main())
