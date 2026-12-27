"""A service paid at Ar Rayyan and given at Al Malqa: its income moves, accounting records the bank
transfer on Branch settlements; cost centers and a branch on each line of a company-wide entry."""
import asyncio, json, re
from playwright.async_api import async_playwright

from support import BASE, OUT, OWNER, PASSWORD, launch_options
from capacity import api


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'status of (401|422)', m.text) else None)
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)

        branches = (await api(pg, 'GET', '/branches'))['body']['data']
        rayyan = next(b['id'] for b in branches if b['name_en'].startswith('Ar Rayyan'))
        malqa = next(b['id'] for b in branches if b['name_en'].startswith('Al Malqa'))
        day = await pg.evaluate("new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date())")
        opts = lambda b: api(pg, 'GET', f'/bookings/options?branch_id={b}')
        at_malqa = {s['name_en']: s for s in (await opts(malqa))['body']['data']['services']}
        service = next(s for s in (await opts(rayyan))['body']['data']['services'] if s['name_en'] in at_malqa and s['staff_ids'] and at_malqa[s['name_en']]['staff_ids'] and s['name_en'] in ('Blow Dry - Short Hair', 'Blow Dry - Medium Hair', 'Blow Dry - Long Hair'))
        slots = (await api(pg, 'GET', f"/bookings/availability?branch_id={rayyan}&date={day}&service_id={service['id']}"))['body']['data']['slots']
        slot = next(s for s in slots if not s['full'])
        there = (await api(pg, 'GET', f"/bookings/availability?branch_id={malqa}&date={day}&service_id={service['id']}"))['body']['data']['slots']
        later = next(s for s in there if s['time'] > slot['time'])
        client = (await api(pg, 'GET', '/clients?per_page=1'))['body']['data'][0]['id']

        visit = await api(pg, 'POST', '/appointments', {'branch_id': rayyan, 'client_id': client, 'date': day, 'status': 'booked', 'source': 'phone', 'notes': 'e2e branch move',
                                                       'lines': [{'service_id': service['id'], 'staff_member_id': slot['staff_ids'][0], 'start': slot['time']}]})
        assert visit['status'] == 201, visit
        visit = visit['body']
        price = visit['total']
        sale = await api(pg, 'POST', '/invoices', {'branch_id': rayyan, 'client_id': client, 'lines': [{'kind': 'service', 'appointment_line_id': visit['lines'][0]['id']}],
                                                   'payments': [{'method': 'card', 'amount': price}]})
        assert sale['status'] == 201, sale
        moved = await api(pg, 'POST', f"/appointments/{visit['id']}/branch", {'line_id': visit['lines'][0]['id'], 'branch_id': malqa, 'date': day, 'start': later['time'], 'staff_member_id': later['staff_ids'][0]})
        assert moved['status'] == 200, moved
        for status in ['in_service', 'completed']:
            r = await api(pg, 'POST', f"/appointments/{visit['id']}/status", {'status': status})
            assert r['status'] == 200, r
        print('sold', sale['body']['code'], 'for', price, 'given at Al Malqa')

        # Accounting › Branch settlements: tick, record the transfer.
        await pg.goto(BASE + '/accounting/branch-settlements')
        await pg.get_by_role('button', name='Tick these services').first.wait_for()
        await pg.screenshot(path=f'{OUT}/branch_moves_open.png', full_page=True)
        await pg.get_by_role('button', name='Tick these services').first.click()
        await pg.get_by_role('button', name='Record bank transfer').click()
        dlg = pg.get_by_role('dialog')
        await dlg.get_by_label('Bank reference').fill('SNB-E2E-1')
        await pg.screenshot(path=f'{OUT}/branch_moves_dialog.png')
        await dlg.get_by_role('button', name='Record bank transfer').click()
        await pg.get_by_text(re.compile(r'Settlement BS-\d+ recorded')).first.wait_for()
        await pg.get_by_role('tab', name='Transfers recorded').click()
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}/branch_moves_settled.png', full_page=True)
        await pg.get_by_text('SNB-E2E-1').first.wait_for()
        await pg.screenshot(path=f'{OUT}/branch_moves_settled.png', full_page=True)

        # The journal of the move: income out of Ar Rayyan, into Al Malqa.
        entry = (await api(pg, 'GET', '/accounting/journals?source_type=branch_move&per_page=1'))['body']['data'][0]['id']
        await pg.goto(BASE + f'/accounting/journals/{entry}')
        await pg.get_by_text('Inter-branch balances').first.wait_for()
        await pg.screenshot(path=f'{OUT}/branch_moves_entry.png', full_page=True)

        # Cost centers, and a company-wide entry split over the branches.
        await pg.goto(BASE + '/accounting/cost-centers')
        await pg.get_by_placeholder('Code').fill('MKT')
        await pg.get_by_placeholder('Name (English)').fill('Marketing')
        await pg.get_by_role('button', name='Add cost center').click()
        await pg.locator('input[value="Marketing"]').wait_for()
        await pg.screenshot(path=f'{OUT}/cost_centers.png', full_page=True)

        await pg.goto(BASE + '/accounting/journals/new')
        rows = pg.locator('tbody tr')
        await rows.first.wait_for()
        await pg.wait_for_function("document.querySelectorAll('tbody tr select option').length > 20")
        # Company-wide: 600 of marketing for Ar Rayyan, 400 for Al Malqa, paid from the bank.
        await pg.get_by_role('button', name='Add a line').click()
        lines = pg.locator('tbody tr')
        for i, (acct, branch, debit, credit) in enumerate([('6400', 'Ar Rayyan Branch', '600', ''), ('6400', 'Al Malqa Branch', '400', ''), ('1130', '', '', '1000')]):
            row = lines.nth(i)
            pick = row.locator('select').first
            await pick.select_option(value=await pick.evaluate("(s, c) => [...s.options].find((o) => o.text.trim().startsWith(c)).value", acct))
            if branch:
                await row.get_by_label('Branch').select_option(label=branch)
                await row.get_by_label('Cost center').select_option(label='MKT · Marketing')
            if debit:
                await row.locator('input[type=number]').nth(0).fill(debit)
            if credit:
                await row.locator('input[type=number]').nth(1).fill(credit)
        await pg.get_by_label('Description').first.fill('Instagram campaign (e2e)')
        await pg.screenshot(path=f'{OUT}/journal_company_wide.png', full_page=True)
        await pg.get_by_role('button', name='Post entry').click()
        await pg.wait_for_url(re.compile(r'/accounting/journals/[0-9a-f-]{36}$'))
        await pg.get_by_text('Marketing').first.wait_for()
        await pg.screenshot(path=f'{OUT}/journal_company_wide_saved.png', full_page=True)

        print(json.dumps(errors))
        await br.close()

asyncio.run(main())
