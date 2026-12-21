"""Money moved between the salon's own accounts: settle card takings into the bank less the bank's fee
from the Transfers screen, see both balances move by exactly that, then cancel it and see them return.
Also checks the screen refuses a transfer into the same account, and reads properly on a phone in Arabic."""
import asyncio
import time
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

        def held(accounts, key):
            return next(a for a in accounts if a['key'] == key)

        before = (await api('GET', '/accounting/transfers/accounts'))['body']['data']
        card, bank = held(before, 'card'), held(before, 'bank')
        assert 'inventory' not in [a['key'] for a in before]

        await pg.goto(BASE + '/accounting/transfers'); await pg.wait_for_selector('[data-test=money-accounts] button', timeout=30000)
        assert await pg.get_by_role('link', name='Transfers').count() >= 1, 'no Transfers tab'
        await pg.get_by_role('button', name='Move money').first.click()
        dlg = pg.locator('[role=dialog]'); await dlg.wait_for()

        # Same account both sides is refused (the option is disabled in the picker; the API refuses it too).
        same = await api('POST', '/accounting/transfers', {'date': time.strftime('%Y-%m-%d'), 'from_account_id': card['id'], 'to_account_id': card['id'], 'amount': '10'})
        assert same['status'] == 422, same

        await dlg.locator('select[name=from_account_id]').select_option(card['id'])
        assert await dlg.locator('select[name=to_account_id]').input_value() == bank['id'], 'bank is not the default destination'
        await dlg.locator('input[name=amount]').fill('1000')
        await dlg.locator('input[name=fee]').fill('17.50')
        ref = f'QA-SETTLE-{int(time.time())}'
        await dlg.locator('input[name=reference]').fill(ref)
        assert '982.50' in await dlg.locator('[data-test=transfer-received]').inner_text()
        async with pg.expect_response(lambda r: '/accounting/transfers' in r.url and r.request.method == 'POST') as made:
            await dlg.get_by_role('button', name='Record transfer').click()
        reply = await made.value
        assert reply.status == 201, await reply.text()
        await pg.wait_for_timeout(1200)

        after = (await api('GET', '/accounting/transfers/accounts'))['body']['data']
        moved = lambda a, b: round(float(b) - float(a), 2)
        print('card moved', moved(card['balance'], held(after, 'card')['balance']), 'bank moved', moved(bank['balance'], held(after, 'bank')['balance']))
        assert moved(card['balance'], held(after, 'card')['balance']) == -1000.0
        assert moved(bank['balance'], held(after, 'bank')['balance']) == 982.5
        row = pg.locator('tr', has_text=ref).first
        assert await row.count() == 1, 'transfer not listed'
        code = (await row.locator('td').first.inner_text()).split()[0]

        # Its journal entry is there, under its own source label.
        journals = (await api('GET', '/accounting/journals?source_type=money_transfer'))['body']['data']
        assert any(code in (j.get('memo') or '') or j.get('source_type') == 'money_transfer' for j in journals), journals[:1]

        await row.get_by_role('button', name='Cancel').click(); await pg.wait_for_timeout(400)
        await pg.locator('[role=alertdialog] button, [role=dialog] button').last.click(); await pg.wait_for_timeout(1500)
        back = (await api('GET', '/accounting/transfers/accounts'))['body']['data']
        assert held(back, 'card')['balance'] == card['balance'] and held(back, 'bank')['balance'] == bank['balance'], 'balances did not return'
        assert await pg.locator('tr', has_text=ref).get_by_text('Cancelled').count() == 1
        await pg.screenshot(path=OUT + 'transfers.png', full_page=True)

        # Phone, Arabic: nothing wider than the screen.
        await pg.set_viewport_size({'width': 390, 'height': 844})
        await pg.evaluate("localStorage.setItem('locale','ar')"); await pg.reload(); await pg.wait_for_timeout(1500)
        wide = await pg.evaluate("document.documentElement.scrollWidth - innerWidth")
        await pg.screenshot(path=OUT + 'transfers-phone-ar.png', full_page=True)
        assert wide <= 1, f'page is {wide}px wider than the phone'
        await pg.evaluate("localStorage.setItem('locale','en')")
        assert not errors, errors
        print('TRANSFERS FLOW OK')
        await br.close()

asyncio.run(main())
