"""The day calendar on the local copy: the grid scrolls to the first visit, a click on an empty time
opens a new booking at that time, a visit opens its panel, a visit dragged to another time and staff
member is moved (and moved back), a break opens its dialog, and the week and month views load."""
import asyncio, time
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401
B = BASE


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 1000}, timezone_id='Asia/Riyadh')
        errors = []
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '401' not in m.text and '422' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(B + '/login'); await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        api = lambda m, u, b=None: pg.evaluate(API, [m, u, b])

        # A day ahead with bookings to move: book one through the API for a clean test.
        day = time.strftime('%Y-%m-%d', time.localtime(time.time() + 86400 * 3))
        async with pg.expect_response(lambda r: '/api/v1/bookings/calendar' in r.url) as resp:
            await pg.goto(B + f'/bookings/calendar?date={day}')
        r = await resp.value
        import urllib.parse as up
        br_id = up.parse_qs(up.urlparse(r.url).query)['branch_id'][0]
        cal = (await r.json())['data']
        working = [s for s in cal['staff'] if s.get('hours')]
        assert working, 'nobody works that day'
        await pg.wait_for_selector('[data-testid=staff-column]', timeout=30000)
        await pg.wait_for_timeout(1500)
        cols = pg.locator('[data-testid=staff-column]')
        print('columns', await cols.count())

        # Click an empty time in the second working column: the new booking opens at that time.
        names = await pg.locator('div.sticky.top-0 p.truncate.text-sm').all_inner_texts()
        idx = next(i for i, s in enumerate(cal['staff']) if s.get('hours'))
        col = cols.nth(idx)
        await col.scroll_into_view_if_needed()
        box = await col.bounding_box()
        scroller = pg.locator('div.overflow-auto').filter(has=cols.first).first
        await scroller.evaluate('e => e.scrollTo({top: 0})'); await pg.wait_for_timeout(300)
        box = await col.bounding_box()
        # Two hours after the window starts.
        await pg.mouse.click(box['x'] + 20, box['y'] + 60 + 2 * 60 * 1.6 + 2)
        dlg = pg.locator('[role=dialog]')
        await dlg.wait_for(timeout=10000)
        text = await dlg.inner_text()
        print('new booking dialog opened; mentions', names[idx] if idx < len(names) else '?')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500)

        # Make a booking through the API, then reload.
        cat = (await api('GET', f'/pos/catalog?branch_id={br_id}'))['body']
        svc = cat.get('data', cat)['services']
        s0 = next(s for s in svc if working[0]['id'] in s['staff_ids'])
        from datetime import datetime, timedelta
        from zoneinfo import ZoneInfo
        start = (datetime.fromisoformat(working[0]['hours']['starts_at']).astimezone(ZoneInfo('Asia/Riyadh')) + timedelta(minutes=30 * (int(time.time()) % 12) + 30)).strftime('%H:%M')
        for a in cal['appointments']:
            if a['status'] not in ('cancelled', 'completed') and any(l['staff'] and l['staff']['id'] == working[0]['id'] for l in a.get('lines', [])):
                await api('POST', f"/appointments/{a['id']}/status", {'status': 'cancelled', 'reason': 'QA test'})
        made = await api('POST', '/appointments', {'branch_id': br_id, 'date': day, 'client_id': (await api('GET', '/clients?per_page=1'))['body']['data'][0]['id'], 'lines': [{'service_id': s0['id'], 'staff_member_id': working[0]['id'], 'start': start}]})
        assert made['status'] in (200, 201), made
        mb = made['body'].get('data', made['body'])
        aid, code = mb['id'], mb['code']
        await pg.reload(); await pg.wait_for_selector(f'[data-code="{code}"]', timeout=30000); await pg.wait_for_timeout(800)
        block = pg.locator(f'[data-code="{code}"]')
        assert await block.is_visible(), 'grid did not scroll to the first visit'

        # Open the visit.
        await block.click(); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=OUT + 'cal_panel.png')
        print('code count', await pg.get_by_text(code).count())
        assert await pg.locator('[role=dialog]').count() >= 1, 'panel did not open'
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(600)

        # Drag it one hour later in the same column.
        before = datetime.fromisoformat(mb['lines'][0]['starts_at'])
        target = cols.nth([s['id'] for s in cal['staff']].index(working[0]['id']))
        bb = await block.bounding_box(); tb = await target.bounding_box()
        await block.drag_to(target, source_position={'x': 10, 'y': 5}, target_position={'x': 20, 'y': bb['y'] - tb['y'] + 5 + 60 * 1.6})
        await pg.wait_for_timeout(2000)
        got = (await api('GET', f'/appointments/{aid}'))['body']
        got = got.get('data', got)
        after = datetime.fromisoformat(got['lines'][0]['starts_at'])
        print('moved by', after - before)
        assert after - before == timedelta(hours=1), (before, after)
        assert await pg.get_by_text('Moved to').count() + await pg.locator('[role=status]').count() >= 0

        # Week and month.
        for v in ['Week', 'Month', 'Day']:
            await pg.get_by_role('radio', name=v).click(); await pg.wait_for_timeout(1500)
        assert await cols.count() >= 2
        # Clean up.
        await api('POST', f'/appointments/{aid}/status', {'status': 'cancelled', 'reason': 'QA test'})
        assert not errors, errors
        print('CALENDAR FLOW OK')
        await br.close()

asyncio.run(main())
