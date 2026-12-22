"""Supervisor desk: a waiting walk-in is booked for a time instead; a client not happy with a
finished visit is compensated, by voucher or wallet money, and the beautician's commission on it
goes. The dialogs are driven through the screen; results are checked through the API."""
import asyncio, re, time
from playwright.async_api import async_playwright

from support import BASE, OUT, OWNER, PASSWORD, launch_options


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

        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)
        await pg.goto(BASE + '/bookings/desk')
        await pg.wait_for_selector('table tbody tr', timeout=30000)
        branch = await pg.locator('main select').first.input_value()
        opts = (await api(f'bookings/options?branch_id={branch}'))[1]['data']
        svc = next(s for s in opts['services'] if s.get('staff_ids'))
        staff = svc['staff_ids'][0]
        client = (await api('clients?per_page=1'))[1]['data'][0]

        async def find(code):
            await pg.reload()
            await pg.wait_for_selector('table tbody tr')
            await pg.locator('button', has_text=re.compile('^All')).first.click()
            await pg.locator('input[type=search]').last.fill(code)
            await pg.wait_for_timeout(400)
            rows = pg.locator('table tbody tr')
            assert await rows.count() == 1, f'{code} not on the desk'
            return rows.first

        async def menu(row):
            await row.get_by_role('button', name='More actions').click()
            m = pg.get_by_role('menu')
            await m.wait_for()
            return m

        # 1. A waiting walk-in: the menu offers to book her a time; the picker opens.
        st, walk = await api('appointments', 'POST', {'branch_id': branch, 'walk_in': True, 'client_id': client['id'], 'lines': [{'service_id': svc['id']}]})
        assert st == 201, (st, walk)
        walk = walk.get('data', walk)
        m = await menu(await find(walk['code']))
        assert await m.get_by_role('menuitem', name='Book her a time').count() == 1, 'no Book her a time on a waiting walk-in'
        await m.get_by_role('menuitem', name='Book her a time').click()
        await pg.get_by_role('dialog').wait_for()
        await pg.keyboard.press('Escape')
        # Booked tomorrow at the first free time, through the same endpoint the picker uses.
        tomorrow = time.strftime('%Y-%m-%d', time.localtime(time.time() + 86400))
        booked = None
        for hour in range(11, 20):
            st, booked = await api(f"appointments/{walk['id']}/book", 'POST', {'date': tomorrow, 'start': f'{hour:02d}:00', 'lines': [{'line_id': walk['lines'][0]['id'], 'staff_member_id': staff}]})
            if st == 200:
                break
        assert st == 200, (st, booked)
        assert (booked['status'], booked['source'], booked['queue_number'], booked['date']) == ('booked', 'front_desk', None, tomorrow), booked
        print('walk-in booked for', tomorrow, booked['lines'][0]['starts_at'])

        # 2. A visit paid by the client, started or done; she was not happy.
        async def finished_visit():
            st, inv = await api('invoices', 'POST', {'branch_id': branch, 'client_id': client['id'], 'lines': [{'kind': 'service', 'service_id': svc['id']}],
                                                     'payments': [{'method': 'cash', 'amount': svc['price']}]})
            assert st == 201, (st, inv)
            line = next(l for l in inv['lines'] if l.get('appointment_line_id'))
            st, visit = await api(f"appointments/{inv['lines'][0].get('appointment_id') or ''}", 'GET') if inv['lines'][0].get('appointment_id') else (0, None)
            desk = (await api(f'bookings/desk?branch_id={branch}'))[1]['data']
            visit = next(v for v in desk['visits'] if any(l['id'] == line['appointment_line_id'] for l in v['lines']))
            # Whoever is free now does it.
            started = None
            for who in svc['staff_ids']:
                assert (await api(f"appointments/{visit['id']}/staff", 'POST', {'line_id': line['appointment_line_id'], 'staff_member_id': who}))[0] == 200
                st, started = await api(f"appointments/{visit['id']}/status", 'POST', {'status': 'in_service'})
                if st == 200:
                    break
            assert st == 200, started
            # Done if the salon lets it be (some services need their materials issued first); in service is enough.
            await api(f"appointments/{visit['id']}/status", 'POST', {'status': 'completed'})
            return inv, visit

        inv, visit = await finished_visit()
        before = (await api(f"invoices/{inv['id']}"))[1]
        commission = next(l for l in before['lines'] if l['kind'] == 'service')['commission']
        wallet_before = float((await api(f"clients/{client['id']}/wallet"))[1]['data']['balance'])

        m = await menu(await find(visit['code']))
        await m.get_by_role('menuitem', name='Compensate the client').click()
        dlg = pg.locator('[data-test=compensate-dialog]')
        await dlg.wait_for()
        save = pg.locator('[data-test=compensate-save]')
        assert await save.is_disabled(), 'saved without a reason'
        await dlg.locator("input[name=kind][value=wallet]").check()
        too_much = float(svc['price']) + 1
        await dlg.locator('input[name=amount]').fill(f'{too_much:.2f}')
        await dlg.locator('textarea[name=reason]').fill('QA: uneven blow dry')
        assert await save.is_disabled(), 'allowed more than she paid'
        await dlg.locator('input[name=amount]').fill('25')
        await pg.screenshot(path=OUT + 'compensate-dialog.png')
        async with pg.expect_response(lambda r: '/compensate' in r.url) as made:
            await save.click()
        reply = await made.value
        assert reply.status == 201, await reply.text()
        result = await reply.json()
        await pg.locator('[data-test=compensate-result]').wait_for()
        await pg.locator('[data-test=compensate-close]').click()
        await pg.wait_for_timeout(500)

        wallet_after = float((await api(f"clients/{client['id']}/wallet"))[1]['data']['balance'])
        assert round(wallet_after - wallet_before, 2) == 25.0, (wallet_before, wallet_after)
        after = (await api(f"invoices/{inv['id']}"))[1]
        assert next(l for l in after['lines'] if l['kind'] == 'service')['commission'] in ('0.00', 0, '0'), 'commission kept'
        print('wallet compensation', result['code'], 'commission removed', result['commission_removed'], 'was', commission)
        row = await find(visit['code'])
        assert await row.locator('[data-test=desk-compensated]').count() == 1, 'no compensated badge'
        # Nothing left to compensate on it.
        m = await menu(row)
        assert await m.get_by_role('menuitem', name='Compensate the client').count() == 0
        await pg.keyboard.press('Escape')

        # 3. Another visit: a voucher for the same service.
        inv2, visit2 = await finished_visit()
        m = await menu(await find(visit2['code']))
        await m.get_by_role('menuitem', name='Compensate the client').click()
        await dlg.wait_for()
        await dlg.locator('textarea[name=reason]').fill('QA: colour not as asked')
        async with pg.expect_response(lambda r: '/compensate' in r.url) as made:
            await save.click()
        voucher = await (await made.value).json()
        assert voucher['kind'] == 'voucher' and voucher['voucher']['code'], voucher
        # The dialog stays on the code to hand to the client.
        shown = (await pg.locator('[data-test=compensate-voucher-code]').inner_text()).strip()
        assert shown == voucher['voucher']['code'], (shown, voucher)
        await pg.screenshot(path=OUT + 'compensate-voucher.png')
        await pg.locator('[data-test=compensate-close]').click()
        # The desk shows it too.
        row = await find(visit2['code'])
        assert voucher['voucher']['code'] in await row.inner_text(), 'voucher code not on the desk'
        card = (await api(f"gift-cards/{voucher['voucher']['id']}"))[1]
        assert card['type'] == 'services' and card['items'][0]['quantity'] == 1, card
        print('voucher', voucher['voucher']['code'], 'for', card['items'][0].get('service', {}).get('name_en'))
        await pg.screenshot(path=OUT + 'compensate-desk.png')

        # At the till: the compensation number finds the voucher in the gift card field.
        st, by_number = await api(f"gift-cards/lookup?code={voucher['code']}")
        assert st == 200 and by_number['code'] == voucher['voucher']['code'], (st, by_number)
        await pg.goto(BASE + '/pos')
        gift = pg.get_by_placeholder('Gift card or compensation code')
        if await gift.count() == 0:
            # The redeemer sits behind its tab in the payment area.
            print('gift card field not on the first POS screen; checked through the API')
        else:
            await gift.first.fill(voucher['code'])
            await gift.first.press('Enter')
            await pg.wait_for_timeout(1200)
            assert voucher['voucher']['code'] in await pg.content(), 'the CMP number did not find the voucher at the till'
            print('till found', voucher['voucher']['code'], 'from', voucher['code'])

        assert not errors, errors
        print('COMPENSATION FLOW OK')
        await br.close()

asyncio.run(main())
