"""Finance report 1.3 after the fixes: each point tried again through the screens on the local copy."""
import asyncio, json, re
from playwright.async_api import async_playwright
from support import BASE, OUT, OWNER, PASSWORD, launch_options
from capacity import api

R = {}
def note(k, v): R[k] = v; print(k, '→', v)

async def pick(select, code):
    await select.select_option(value=await select.evaluate("(s, c) => { const o = [...s.options].find((o) => o.text.trim().startsWith(c)); return o ? o.value : '' }", code))

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        today = await pg.evaluate("new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date())")
        shot = lambda n, full=True: pg.screenshot(path=f'{OUT}/fix_{n}.png', full_page=full)
        visible_errors = lambda: pg.evaluate("[...document.querySelectorAll('.text-danger')].map(e => e.innerText.trim()).filter(t => t.length > 8)")

        async def step(name, fn):
            try: await fn()
            except Exception as e:
                note(name, f'STEP FAILED: {e.__class__.__name__}: {str(e)[:160]}'); await shot('fail_' + name.split()[0])
                await pg.keyboard.press('Escape')

        # 20
        async def s20():
            await pg.goto(BASE + '/'); await pg.wait_for_timeout(2000); await shot('20_dashboard', False)
            note('20 owner sees', await pg.evaluate("document.body.innerText.match(/\\b(Staff|Owner)\\b/)?.[0]"))
        await step('20', s20)

        # 17
        async def s17():
            await pg.goto(BASE + '/accounting/suppliers')
            await pg.get_by_role('button', name='New supplier').click()
            dlg = pg.get_by_role('dialog')
            await dlg.get_by_label('Name (English)').fill('QA-FIX Supplier')
            await dlg.get_by_label('VAT number').fill('111111111111111')
            await dlg.get_by_role('button', name=re.compile('^(Save|Add|Create)')).last.click()
            await pg.wait_for_timeout(1500); await shot('17_supplier_vat', False)
            note('17 VAT 111111111111111', await dlg.inner_text() if await dlg.count() else 'dialog closed (saved?)')
            await dlg.get_by_label('VAT number').fill('300000000000003')
            await dlg.get_by_role('button', name=re.compile('^(Save|Add|Create)')).last.click()
            await pg.wait_for_timeout(1500)
        await step('17', s17)

        async def bill_form(number, amount, vat=None):
            await pg.goto(BASE + '/accounting/bills/new')
            await pg.wait_for_function("document.querySelectorAll('select option').length > 20")
            await pg.locator('select').first.select_option(label='QA-FIX Supplier')
            await pg.get_by_label("Supplier's invoice number").fill(number)
            await pg.get_by_label('Bill date').fill(today)
            row = pg.locator('tbody tr').first
            await pick(row.locator('select').first, '6400')
            await row.locator('input[type=number]').nth(0).fill(str(amount))
            if vat is not None:
                await row.locator('input[type=number]').nth(1).fill(str(vat))
            await pg.get_by_role('button', name='Post bill').click()
            try:
                await pg.wait_for_url(re.compile(r'/accounting/bills/[0-9a-f-]{36}$'), timeout=5000)
                await pg.wait_for_timeout(1000)
                return pg.url.rsplit('/', 1)[1]
            except Exception:
                return None

        # 1
        async def s1():
            b = await bill_form('QA-FIX-1', 100, 999); await shot('01_vat')
            note('1 VAT 999 on 100', 'POSTED' if b else f'refused: {await visible_errors()}')
        await step('1', s1)

        # 2
        S = {}
        async def s2():
            S['b'] = await bill_form('QA-FIX-2b', 10)
            again = await bill_form('qa-fix-2b', 10); await shot('02_duplicate')
            note('2 same supplier invoice twice', 'POSTED TWICE' if again else f"first {bool(S['b'])}, second refused: {await visible_errors()}")
        await step('2', s2)

        # 3 + 12
        async def s3():
            await pg.goto(BASE + f"/accounting/bills/{S['b']}")
            await pg.get_by_role('button', name='Record a payment').click()
            pd = pg.get_by_role('dialog')
            opts = await pd.locator('select').first.evaluate("s => [...s.options].map(o => o.text.trim()).filter(Boolean)")
            note('3 pay-from accounts offered', opts)
            await pick(pd.locator('select').first, '1130')
            await pd.get_by_label('Date').fill('2026-11-20')
            await pd.get_by_role('button', name=re.compile('Record|Pay|Save')).last.click()
            await pg.wait_for_timeout(1500); await shot('12_payment_before_bill', False)
            note('12 payment dated before the bill', await pd.inner_text() if await pd.count() else 'dialog closed')
            await pg.keyboard.press('Escape')
        await step('3', s3)

        # 18
        async def s18():
            await pg.goto(BASE + f"/accounting/bills/{S['b']}")
            await pg.get_by_role('button', name='Cancel bill').click()
            await pg.wait_for_timeout(800); await shot('18_cancel_message', False)
            note('18 cancel message', (await pg.get_by_role('dialog').inner_text())[:200])
            await pg.keyboard.press('Escape')
        await step('18', s18)

        # 4 + 22
        async def s4():
            await pg.goto(BASE + '/accounting/transfers')
            await pg.get_by_role('button', name='Move money').click()
            td = pg.get_by_role('dialog')
            sels = td.locator('select')
            await pick(sels.nth(0), '1120'); await pick(sels.nth(1), '1130')
            await td.get_by_label('Amount moved').fill('5000000')
            await td.get_by_label('Date').fill(today)
            over = await td.evaluate("d => [...d.querySelectorAll('select')].map(s => s.getBoundingClientRect().right > d.querySelector('form').getBoundingClientRect().right + 1)")
            note('22 a box runs past the window', over)
            await shot('22_move_money_window', False)
            await td.get_by_role('button', name=re.compile('Record|Move|Save')).last.click()
            await pg.wait_for_timeout(1500); await shot('04_transfer', False)
            note('4 5,000,000 out of petty cash', await visible_errors())
            await pg.keyboard.press('Escape')
        await step('4', s4)

        # 9 + 10
        async def s9():
            async def journal(date, lines):
                await pg.goto(BASE + '/accounting/journals/new')
                await pg.wait_for_function("document.querySelectorAll('tbody tr select option').length > 20")
                await pg.get_by_label('Date').first.fill(date)
                rows = pg.locator('tbody tr')
                for i, (code, dr, cr) in enumerate(lines):
                    r = rows.nth(i)
                    await pick(r.locator('select').first, code)
                    if dr: await r.locator('input[type=number]').nth(0).fill(dr)
                    if cr: await r.locator('input[type=number]').nth(1).fill(cr)
                await pg.get_by_role('button', name='Post entry').click()
                try:
                    await pg.wait_for_url(re.compile(r'/accounting/journals/[0-9a-f-]{36}$'), timeout=4000); return True
                except Exception:
                    return False
            ok = await journal('2030-12-31', [('6400', '100', ''), ('1130', '', '100')]); await shot('09_future')
            note('9 entry dated 2030', 'POSTED' if ok else f'refused: {await visible_errors()}')
            ok = await journal(today, [('1210', '50', ''), ('1130', '', '50')]); await shot('10_receivable')
            note('10 receivable with no client', 'POSTED' if ok else f'refused: {await visible_errors()}')
            # With a client picked it posts.
            box = pg.get_by_placeholder('Client…')
            await box.fill('a'); await pg.wait_for_timeout(1200)
            await pg.locator('ul li button').first.click()
            await shot('10_client_picked', False)
            await pg.get_by_role('button', name='Post entry').click()
            try:
                await pg.wait_for_url(re.compile(r'/accounting/journals/[0-9a-f-]{36}$'), timeout=5000)
                S['je'] = pg.url.rsplit('/', 1)[1]
                note('10 with a client picked', 'posted')
            except Exception:
                note('10 with a client picked', f'not posted: {await visible_errors()}')
        await step('9', s9)

        # 5
        async def s5():
            await pg.goto(BASE + f"/accounting/journals/{S['je']}")
            await pg.get_by_role('button', name=re.compile('Reverse')).click()
            rd = pg.get_by_role('dialog')
            await pg.wait_for_timeout(500)
            note('5 reversal date offered / min', [await rd.get_by_label('Date').input_value(), await rd.get_by_label('Date').get_attribute('min')])
            await shot('05_reverse_dialog', False)
            await pg.keyboard.press('Escape')
            r = await api(pg, 'POST', f"/accounting/journals/{S['je']}/reverse", {'date': '2026-01-01'})
            note('5 reversal dated before the entry (API)', (r['status'], str(r['body'])[:140]))
        await step('5', s5)

        # 19
        async def s19():
            await pg.goto(BASE + '/accounting/journals/0194d1a3-0000-7000-8000-000000000000'); await pg.wait_for_timeout(3000)
            await shot('19_missing', False)
            note('19 missing entry page', (await pg.locator('main').inner_text())[-160:])
        await step('19', s19)

        # 6
        async def s6():
            ov = (await api(pg, 'GET', '/accounting/overview'))['body']
            pl = (await api(pg, 'GET', f'/accounting/reports/profit-loss?from={today[:8]}01&to={today}'))['body']
            await pg.goto(BASE + '/accounting'); await pg.wait_for_timeout(2500); await shot('06_overview')
            note('6 this month: overview vs P&L', [ov['months'][-1]['profit'], pl.get('profit')])
        await step('6', s6)

        # 11
        async def s11():
            sups = (await api(pg, 'GET', '/accounting/suppliers?per_page=200'))['body']['data']
            payable = next(a for a in (await api(pg, 'GET', '/accounting/accounts'))['body']['data'] if a['key'] == 'payable')
            diffs = []
            for s in sups[:40]:
                led = (await api(pg, 'GET', f"/accounting/reports/ledger?account_id={payable['id']}&party_type=supplier&party_id={s['id']}&from=2000-01-01&to=2100-01-01"))['body']
                closing = led.get('closing') or led.get('balance')
                if closing is not None and abs(-float(closing) - float(s['balance'])) > 0.009 and abs(float(closing) - float(s['balance'])) > 0.009:
                    diffs.append((s['name_en'], s['balance'], closing))
            note('11 suppliers whose list balance differs from the ledger', diffs[:5] or 'none')
        await step('11', s11)

        print('ERRORS', errs)
        json.dump(R, open(f'{OUT}/fix_results.json', 'w'), indent=1, default=str)
        await br.close()

if __name__ == '__main__':
    asyncio.run(main())
