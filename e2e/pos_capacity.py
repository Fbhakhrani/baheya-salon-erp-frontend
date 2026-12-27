"""POS: date → time → beautician for a service whose department is full (local copy)."""
import asyncio, json, re, sys
from playwright.async_api import async_playwright
from support import BASE, OUT, OWNER, PASSWORD, launch_options
from capacity import api

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        branches = (await api(pg, 'GET', '/branches'))['body']['data']
        rayyan = next(b['id'] for b in branches if b['name_en'].startswith('Ar Rayyan'))
        services = (await api(pg, 'GET', f'/bookings/options?branch_id={rayyan}'))['body']['data']['services']
        blow = next(s for s in services if s['name_en'] == 'Blow Dry - Short Hair')
        day = await pg.evaluate("(() => { const d = new Date(Date.now() + 86400000); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(d) })()")
        slots = (await api(pg, 'GET', f"/bookings/availability?branch_id={rayyan}&date={day}&service_id={blow['id']}"))['body']['data']['slots']
        slot = next(s for s in slots if len(s['staff_ids']) >= 2 and not s['full'])
        client = (await api(pg, 'GET', '/clients?per_page=1'))['body']['data'][0]['id']
        first = await api(pg, 'POST', '/appointments', {'branch_id': rayyan, 'client_id': client, 'date': day, 'status': 'booked', 'source': 'phone', 'notes': 'e2e pos capacity',
            'lines': [{'service_id': blow['id'], 'staff_member_id': slot['staff_ids'][0], 'start': slot['time']}]})
        assert first['status'] == 201, first
        print('seat taken at', day, slot['time'])
        await pg.goto(BASE + '/pos')
        await pg.wait_for_timeout(3000)
        await pg.get_by_text('Date first', exact=True).click()
        await pg.get_by_text('Blow Dry - Short Hair', exact=True).first.click()
        dlg = pg.get_by_role('dialog')
        await dlg.get_by_text('Choose the day').wait_for()
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}/pos_cap_date.png')
        dnum = str(int(day[-2:]))
        await dlg.get_by_role('button', name=re.compile(r'^\s*' + dnum + r'\s*$')).first.click()
        await dlg.get_by_text('Choose the time').wait_for()
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{OUT}/pos_cap_time.png')
        await dlg.get_by_role('button', name=re.compile('^' + slot['time'])).first.click()
        await pg.get_by_text('Book it anyway?').wait_for()
        await pg.screenshot(path=f'{OUT}/pos_cap_reason.png')
        note = pg.get_by_role('dialog').filter(has_text='Book it anyway?')
        await note.locator('textarea, input').first.fill('VIP client, agreed by the manager')
        await note.get_by_role('button', name='OK').click()
        await pg.get_by_text('Choose the beautician').wait_for()
        await pg.screenshot(path=f'{OUT}/pos_cap_staff.png')
        await pg.get_by_role('dialog').get_by_role('button').filter(has_text=re.compile('Beautician|Cashier')).first.click()
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{OUT}/pos_cap_cart.png')
        held = (await api(pg, 'GET', f"/bookings/availability?branch_id={rayyan}&date={day}&service_id={blow['id']}"))['body']['data']['slots']
        print('held line takes a seat:', [s['full'] for s in held if s['time'] == slot['time']])
        print(json.dumps({'first': first['body']['id'], 'errors': errors}))
        await br.close()

asyncio.run(main())
