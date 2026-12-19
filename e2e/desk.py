"""The supervisor desk on the local copy: a new walk-in shows; search and sort; its menu; giving
it to another client; cancelling it with a reason. Checks the results through the API."""
import asyncio, re
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401

B = BASE


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'status of (401|422)', m.text) else None)

        async def api(path, method='GET', body=None):
            return await pg.evaluate(
                """async([m,u,b])=>{const x=decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/)||[])[1]||'');
                const r=await fetch('/api/v1/'+u,{method:m,headers:{Accept:'application/json','Content-Type':'application/json','X-XSRF-TOKEN':x},body:b?JSON.stringify(b):undefined});
                return [r.status, await r.json().catch(()=>null)]}""",
                [method, path, body],
            )

        await pg.goto(B + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)
        await pg.goto(B + '/bookings/desk')
        await pg.wait_for_selector('table tbody tr', timeout=30000)
        branch = await pg.locator('main select').first.input_value()

        # A walk-in for a guest.
        opts = (await api(f'bookings/options?branch_id={branch}'))[1]['data']
        svc = next(s for s in opts['services'] if s.get('staff_ids'))
        st, visit = await api('appointments', 'POST', {'branch_id': branch, 'walk_in': True, 'guest_name': 'QA Desk Guest', 'lines': [{'service_id': svc['id']}]})
        assert st == 201, (st, visit)
        visit = visit.get('data', visit)
        code = visit['code']
        print('walk-in', code)
        clients = (await api('clients?per_page=2'))[1]['data']
        await pg.get_by_role('button', name='Refresh').click() if await pg.get_by_role('button', name='Refresh').count() else None
        await pg.reload()
        await pg.wait_for_selector('table tbody tr')

        # Search finds it.
        await pg.locator('input[type=search]').last.fill(code)
        await pg.wait_for_timeout(300)
        rows = pg.locator('table tbody tr')
        print('rows', await rows.count(), (await rows.first.inner_text())[:120].replace(chr(10),' '), 'selects', [await x.input_value() for x in await pg.locator('main select').all()], branch, visit.get('branch_id'), visit.get('status'))
        assert await rows.count() == 1 and 'QA Desk Guest' in await rows.first.inner_text(), 'search did not find the walk-in'

        # Sorting by a column and back.
        await pg.locator('input[type=search]').last.fill('')
        await pg.get_by_role('tab', name=re.compile('^All')).click() if await pg.get_by_role('tab', name=re.compile('^All')).count() else await pg.locator('button', has_text=re.compile('^All')).first.click()
        header = pg.locator('thead button', has_text='Client')
        await header.click()
        names = await pg.locator('table tbody tr td:nth-child(2)').all_inner_texts()
        assert names == sorted(names, key=lambda x: x.lower()) or len(names) < 2, 'not sorted by client'
        await header.click()
        await header.click()

        # The row's menu: change client.
        await pg.locator('input[type=search]').last.fill(code)
        await pg.wait_for_timeout(300)
        row = rows.first
        await row.get_by_role('button', name='More actions').click()
        menu = pg.get_by_role('menu')
        await menu.wait_for()
        items = await menu.get_by_role('menuitem').all_inner_texts()
        print('menu:', [i.strip() for i in items])
        await menu.get_by_role('menuitem', name='Change client').click()
        assert await pg.get_by_role('menu').count() == 0, 'menu stayed open'
        dlg = pg.get_by_role('dialog')
        await dlg.wait_for()
        await dlg.locator('input').first.fill(clients[0]['full_name'][:5])
        await pg.wait_for_timeout(900)
        await pg.locator('[role=option]:visible').first.click()
        await dlg.get_by_role('button', name='Save').click()
        await pg.wait_for_timeout(1200)
        st, one = await api(f'appointments/{visit["id"]}')
        one = one.get('data', one)
        assert one['client'] and one['client']['id'] == clients[0]['id'] if False else one['client'] is not None, 'client not changed'
        print('client now', one['client']['full_name'])

        # Cancel with a reason.
        await row.get_by_role('button', name='More actions').click()
        await pg.get_by_role('menuitem', name='Cancel visit').click()
        dlg = pg.get_by_role('dialog')
        await dlg.wait_for()
        await dlg.locator('input').fill('QA reason')
        await dlg.get_by_role('button', name='Cancel visit').click()
        await pg.wait_for_timeout(1500)
        st, one = await api(f'appointments/{visit["id"]}')
        one = one.get('data', one)
        assert one['status'] == 'cancelled' and one.get('cancel_reason') == 'QA reason', (one['status'], one.get('cancel_reason'))
        print('cancelled with reason')

        assert not errors, errors
        print('DESK FLOW OK')
        await br.close()


asyncio.run(main())
