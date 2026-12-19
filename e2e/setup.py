"""HR setup on the local copy: every section opens with its records; a department, a holiday and
a device are added and deleted again; changing the year and the GOSI month reloads."""
import asyncio, re
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401

B = BASE
SECTIONS = ['Organisation', 'Checklists', 'Leave types', 'Work schedules', 'Holidays & Ramadan', 'Fingerprint devices', 'Salary files', 'GOSI rates', 'Policies']


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'status of (401|422)', m.text) else None)
        await pg.goto(B + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)
        await pg.goto(B + '/people/setup')
        await pg.wait_for_selector('text=Departments', timeout=30000)
        main = pg.locator('main')

        async def section(label):
            await main.get_by_role('button', name=label, exact=True).click()
            await pg.wait_for_timeout(900)

        async def confirm():
            await pg.get_by_role('dialog').get_by_role('button', name='OK').click()
            await pg.wait_for_timeout(900)

        # Every section shows something.
        for s in SECTIONS:
            await section(s)
            text = await main.inner_text()
            assert len(text) > 200, f'{s} looks empty'
            print('section', s, 'ok')

        # Organisation: add and delete a department.
        await section('Organisation')
        card = main.locator('section, div').filter(has=pg.get_by_text('Departments', exact=True)).last
        await main.get_by_role('button', name='Add').first.click()
        dlg = pg.get_by_role('dialog')
        await dlg.get_by_label('Name (English)').fill('QA Setup Dept')
        await dlg.get_by_role('button', name='Save').click()
        await pg.wait_for_selector('text=QA Setup Dept')
        row = main.locator('tr', has_text='QA Setup Dept')
        await row.get_by_role('button', name='Delete').click()
        await confirm()
        assert await main.locator('text=QA Setup Dept').count() == 0, 'department not deleted'
        print('department added and deleted')

        # A required name is checked.
        await main.get_by_role('button', name='Add').first.click()
        await pg.get_by_role('dialog').get_by_role('button', name='Save').click()
        await pg.wait_for_timeout(800)
        assert await pg.get_by_role('dialog').count() == 1, 'empty department was saved'
        await pg.get_by_role('dialog').get_by_role('button', name='Cancel').click()

        # Holidays: another year, add one, delete it.
        await section('Holidays & Ramadan')
        year = main.get_by_label('Year')
        await year.fill('2031')
        await pg.wait_for_timeout(1200)
        assert await main.locator('text=Holidays in 2031').count() or await main.locator('text=2031').count(), 'year did not change'
        await main.get_by_role('button', name='Add').first.click()
        dlg = pg.get_by_role('dialog')
        await dlg.get_by_label('Name (English)').fill('QA Holiday')
        await dlg.get_by_label('From').fill('2031-03-03')
        await dlg.get_by_label('To').fill('2031-03-04')
        await dlg.get_by_role('button', name='Save').click()
        await pg.wait_for_selector('text=QA Holiday')
        await main.locator('li', has_text='QA Holiday').get_by_role('button', name='Delete').click()
        await confirm()
        assert await main.locator('text=QA Holiday').count() == 0, 'holiday not deleted'
        print('holiday added and deleted')

        # Devices: add and delete one.
        await section('Fingerprint devices')
        await main.get_by_role('button', name='Add').first.click()
        dlg = pg.get_by_role('dialog')
        await dlg.locator('input').nth(0).fill('QA Device')
        await dlg.get_by_label('Serial number').fill('QASN000123')
        await dlg.get_by_role('button', name='Save').click()
        await pg.wait_for_selector('text=QA Device')
        await main.locator('li', has_text='QA Device').get_by_role('button', name='Delete').click()
        await confirm()
        assert await main.locator('text=QA Device').count() == 0, 'device not deleted'
        print('device added and deleted')

        # GOSI: another month reloads the rates.
        await section('GOSI rates')
        await main.locator('input[type=month]').fill('2024-01')
        await pg.wait_for_timeout(1000)
        assert await main.locator('table tbody tr').count() > 0, 'no GOSI rates'
        print('gosi ok')

        assert not errors, errors
        print('SETUP FLOW OK')
        await br.close()


asyncio.run(main())
