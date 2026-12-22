"""Walk-ins have their own menu (Queue, All walk-ins; no calendar); Bookings' queue and list show
only booked appointments; the supervisor desk filters walk-ins and appointments, with its tab
counts following. Checks the screens against the API."""
import asyncio, re
from playwright.async_api import async_playwright

from support import BASE, OUT, OWNER, PASSWORD, launch_options


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'status of (401|422)', m.text) else None)

        async def api(path):
            return await pg.evaluate("async(u)=>{const r=await fetch('/api/v1/'+u,{headers:{Accept:'application/json'}});return r.json()}", path)

        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)

        # The menu has Walk-ins; it opens on its queue, with two tabs and no calendar.
        nav = pg.get_by_role('navigation', name=re.compile('main', re.I))
        await pg.get_by_role('link', name='Walk-ins', exact=True).first.click()
        await pg.wait_for_url(re.compile('/walk-ins/queue'))
        tabs = [x.strip() for x in await pg.locator('nav.tab-bar a').all_inner_texts()]
        assert tabs == ['Queue', 'All walk-ins'], tabs
        lit = lambda name: pg.get_by_role('link', name=name, exact=True).last.evaluate("a => a.classList.contains('font-medium')")
        assert await lit('Walk-ins') and not await lit('Bookings'), 'Walk-ins not highlighted'
        assert await pg.get_by_role('button', name='Add walk-in').count() == 1 and await pg.get_by_role('button', name='New booking').count() == 0
        branch = await pg.evaluate("localStorage.getItem('bookings.branch')") or None
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=OUT + 'walk-ins-queue.png')

        board = await api(f'bookings/queue?branch_id={branch}') if branch else None
        cards = await pg.locator('article').all_inner_texts()
        print('walk-ins queue cards', len(cards))

        # All walk-ins: every row a walk-in.
        await pg.get_by_role('link', name='All walk-ins').click()
        await pg.wait_for_url(re.compile('/walk-ins/all'))
        await pg.wait_for_selector('table tbody tr', timeout=20000)
        walk = await api('appointments?kind=walk_in&per_page=50')
        assert all(a['source'] == 'walk_in' for a in walk['data']), 'a booking under walk-ins'
        shown = await pg.locator('table tbody tr').count()
        print('all walk-ins', walk['meta']['total'], 'rows shown', shown)
        assert await lit('Walk-ins')

        # Bookings: calendar, queue, all bookings; the list has no walk-ins.
        await pg.get_by_role('link', name='Bookings', exact=True).first.click()
        await pg.wait_for_url(re.compile('/bookings/'))
        tabs = [x.strip() for x in await pg.locator('nav.tab-bar a').all_inner_texts()]
        assert tabs == ['Calendar', 'Queue', 'All bookings'], tabs
        await pg.get_by_role('link', name='Queue', exact=True).click()
        await pg.wait_for_url(re.compile('/bookings/queue'))
        assert await pg.get_by_role('button', name='New booking').count() == 1 and await pg.get_by_role('button', name='Add walk-in').count() == 0
        booked = await api('appointments?kind=booking&per_page=50')
        assert all(a['source'] != 'walk_in' for a in booked['data']), 'a walk-in under bookings'
        await pg.get_by_role('link', name='All bookings').click()
        await pg.wait_for_selector('table tbody tr', timeout=20000)
        print('all bookings', booked['meta']['total'])

        # Supervisor desk: the filter narrows the rows and the tab counts.
        await pg.goto(BASE + '/desk')
        await pg.wait_for_selector('[data-test=desk-kind]')
        await pg.wait_for_timeout(1500)
        await pg.locator('button', has_text=re.compile('^All')).first.click()
        async def count_all():
            return int((await pg.locator('button', has_text=re.compile('^All')).first.inner_text()).split()[-1])
        both = await count_all()
        await pg.locator('[data-test=desk-kind]').get_by_role('radio', name='Walk-ins').click()
        walk_n = await count_all()
        srcs = await pg.evaluate("""async(b)=>{const r=await fetch('/api/v1/bookings/desk?branch_id='+b,{headers:{Accept:'application/json'}});const j=await r.json();return j.data.visits.map(v=>v.source)}""", await pg.locator('main select').first.input_value())
        assert walk_n == srcs.count('walk_in'), (walk_n, srcs)
        await pg.screenshot(path=OUT + 'desk-walk-ins.png')
        await pg.locator('[data-test=desk-kind]').get_by_role('radio', name='Appointments').click()
        book_n = await count_all()
        assert book_n == len(srcs) - srcs.count('walk_in') and walk_n + book_n == both, (both, walk_n, book_n)
        await pg.locator('[data-test=desk-kind]').get_by_role('radio', name='All').click()
        print('desk all', both, 'walk-ins', walk_n, 'appointments', book_n)

        # The queue's cards: walk-ins only under Walk-ins, bookings only under Bookings.
        branch = await pg.locator('main select').first.input_value()
        if branch:
            board = (await api(f'bookings/queue?branch_id={branch}'))['data']
            everyone = board['waiting'] + board['in_service'] + board['done'] + board['expected']
            walk_codes = {a['code'] for a in everyone if a['source'] == 'walk_in'}
            book_codes = {a['code'] for a in everyone if a['source'] != 'walk_in'}
            for url, mine, other in (('/walk-ins/queue', walk_codes, book_codes), ('/bookings/queue', book_codes, walk_codes)):
                await pg.goto(BASE + url)
                await pg.wait_for_timeout(2000)
                text = await pg.locator('main').inner_text()
                assert not any(c in text for c in other), (url, 'shows the other kind')
            print('queues apart: walk-ins', len(walk_codes), 'bookings', len(book_codes))

        assert not errors, errors
        print('WALK-INS FLOW OK')
        await br.close()

asyncio.run(main())
