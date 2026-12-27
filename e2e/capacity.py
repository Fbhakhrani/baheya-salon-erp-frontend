"""Departments & seats, the seats board, and a manager booking over a full department (local copy)."""
import asyncio, json, re, sys
from playwright.async_api import async_playwright

from support import BASE, OUT, OWNER, PASSWORD, launch_options

STEP = sys.argv[1] if len(sys.argv) > 1 else 'all'


async def api(pg, method, url, body=None):
    return await pg.evaluate("""async ([method, url, body]) => {
        const xsrf = decodeURIComponent((document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN=')) || '').slice(11))
        const r = await fetch('/api/v1' + url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-XSRF-TOKEN': xsrf }, body: body ? JSON.stringify(body) : undefined })
        return { status: r.status, body: await r.json().catch(() => null) }
    }""", [method, url, body])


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

        # Categories: put the hair categories in the Hairstyle department.
        await pg.goto(BASE + '/services/categories')
        await pg.wait_for_selector('table tbody tr')
        for name in ['Blow Dry', 'Hairstyle', 'Haircut']:
            row = pg.locator('tbody tr').filter(has=pg.locator(f'input[value="{name}"]')).first
            await row.get_by_label('Department').select_option(label='Hairstyle')
            await pg.wait_for_timeout(400)
        await pg.screenshot(path=f'{OUT}/capacity_categories.png', full_page=False)

        # Seats: Hairstyle has 1 seat at Ar Rayyan.
        await pg.get_by_role('link', name='Departments & seats').click()
        await pg.screenshot(path=f'{OUT}/capacity_departments_list.png', full_page=True)
        await pg.wait_for_selector('text=Seats at Ar Rayyan Branch')
        seat = pg.get_by_label('Hairstyle: Seats at Ar Rayyan Branch')
        for n in ['2', '1']:
            await seat.fill(n)
            await seat.press('Tab')
            await pg.wait_for_timeout(600)
        await pg.get_by_text('Seats saved').first.wait_for()
        await pg.screenshot(path=f'{OUT}/capacity_departments.png', full_page=True)

        # Two bookings at the same time for the one Hairstyle seat at Ar Rayyan, today.
        branches = (await api(pg, 'GET', '/branches'))['body']['data']
        rayyan = next(b['id'] for b in branches if b['name_en'].startswith('Ar Rayyan'))
        options = (await api(pg, 'GET', f'/bookings/options?branch_id={rayyan}'))['body']['data']
        services = options['services'] if isinstance(options, dict) and 'services' in options else options
        blow = next(s for s in services if s['name_en'] == 'Blow Dry - Short Hair')
        day = await pg.evaluate("new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date())")
        slots = (await api(pg, 'GET', f"/bookings/availability?branch_id={rayyan}&date={day}&service_id={blow['id']}"))['body']['data']['slots']
        slot = next(s for s in slots if len(s['staff_ids']) >= 2 and not s['full'])
        client = (await api(pg, 'GET', '/clients?per_page=1'))['body']['data'][0]['id']
        line = lambda staff: {'branch_id': rayyan, 'client_id': client, 'date': day, 'status': 'booked', 'source': 'phone', 'notes': 'e2e capacity',
                              'lines': [{'service_id': blow['id'], 'staff_member_id': staff, 'start': slot['time']}]}
        first = await api(pg, 'POST', '/appointments', line(slot['staff_ids'][0]))
        assert first['status'] == 201, first
        full = await api(pg, 'POST', '/appointments', line(slot['staff_ids'][1]))
        assert full['status'] == 422 and 'over_capacity' in full['body']['errors'] and 'can_override' in full['body']['errors'], full
        print('refused:', full['body']['errors']['over_capacity'][0])

        # Through the app's own client: the owner is asked for a reason and the booking goes in.
        pending = asyncio.create_task(pg.evaluate("async (body) => { const { http } = await import('/src/app/http.ts'); const r = await http.post('/appointments', body); return r.data.id }", line(slot['staff_ids'][1])))
        dialog = pg.get_by_role('dialog')
        await dialog.get_by_text('is full at').wait_for()
        await pg.screenshot(path=f'{OUT}/capacity_override_ask.png')
        await dialog.locator('textarea, input').first.fill('VIP bride, agreed with the manager')
        await dialog.get_by_role('button', name='OK').click()
        code = await pending
        print('booked over capacity')
        made = [first['body']['id'], code]

        # The seats board.
        await pg.goto(BASE + '/bookings/capacity')
        await pg.get_by_role('heading', name='Booked over capacity').wait_for()
        await pg.screenshot(path=f'{OUT}/capacity_board.png', full_page=True)

        # The booking form marks the full time.
        await pg.goto(BASE + '/bookings/queue')
        await pg.get_by_role('button', name='New booking').click()
        dlg = pg.get_by_role('dialog')
        await dlg.locator('select[id^=svc-]').first.select_option(label='Blow Dry - Short Hair')
        await pg.wait_for_timeout(1500)
        labels = await dlg.locator('select[id^=time-] option').all_inner_texts()
        assert any(slot['time'] in l and 'Full' in l for l in labels), labels
        print('form marks', slot['time'], 'as full')

        # Cancel the test bookings.
        for a in made:
            assert (await api(pg, 'POST', f'/appointments/{a}/status', {'status': 'cancelled', 'reason': 'e2e test'}))['status'] == 200
        print(json.dumps(errors))
        await br.close()

if __name__ == '__main__':
    asyncio.run(main())
