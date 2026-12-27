"""Finance QA report 1.3, run through the screens on the local copy. Records what each point shows; fixes nothing."""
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
        S = {}
        shot = lambda n, full=True: pg.screenshot(path=f'{OUT}/qa_{n}.png', full_page=full)

        # 20. Dashboard role label
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(2500); await shot('20_dashboard', False)
        note('20 role on dashboard', await pg.evaluate("document.body.innerText.match(/\\b(Staff|Owner|Administrator|Admin)\\b/g)?.slice(0,5)"))

        # 17. Supplier with VAT 111111111111111
        await pg.goto(BASE + '/accounting/suppliers')
        await pg.get_by_role('button', name='New supplier').click()
        dlg = pg.get_by_role('dialog')
        await dlg.get_by_label('Name (English)').fill('QA-LOCAL Supplier')
        await dlg.get_by_label('VAT number').fill('111111111111111')
        await dlg.get_by_role('button', name=re.compile('^(Save|Add|Create)')).last.click()
        await pg.wait_for_timeout(1500); await shot('17_supplier')
        sup = next((s for s in (await api(pg, 'GET', '/accounting/suppliers?search=QA-LOCAL'))['body']['data'] if s['name_en'] == 'QA-LOCAL Supplier'), None)
        note('17 VAT 111111111111111 accepted', bool(sup))

        async def bill(number, amount, vat=None, post=True, name=''):
            await pg.goto(BASE + '/accounting/bills/new')
            await pg.wait_for_function("document.querySelectorAll('select option').length > 20")
            await pg.locator('select').first.select_option(label='QA-LOCAL Supplier')
            await pg.get_by_label("Supplier's invoice number").fill(number)
            await pg.get_by_label('Bill date').fill(today)
            row = pg.locator('tbody tr').first
            await pick(row.locator('select').first, '6400')
            await row.locator('input[type=number]').nth(0).fill(str(amount))
            if vat is not None:
                await row.locator('input[type=number]').nth(1).fill(str(vat))
            if name: await shot(name)
            await pg.get_by_role('button', name='Post bill').click()
            await pg.wait_for_url(re.compile(r'/accounting/bills/[0-9a-f-]{36}$'), timeout=8000)
            await pg.wait_for_timeout(1200)
            return pg.url.rsplit('/', 1)[1]

        # 1. VAT 999 on 100
        try:
            b1 = await bill('QA-LOCAL-INV-1', 100, 999, name='01_vat_form'); await shot('01_vat_posted')
            d = (await api(pg, 'GET', f'/accounting/bills/{b1}'))['body']
            note('1 bill 100 + VAT 999 posted', f"{d.get('code')} status={d.get('status')} vat={d.get('vat')} total={d.get('total')}")
        except Exception as e: note('1 bill 100 + VAT 999 posted', f'refused/failed: {e.__class__.__name__}'); await shot('01_vat_refused')

        # 2. Same supplier invoice twice
        codes = []
        for i in range(2):
            try:
                b = await bill('QA-LOCAL-INV-2', 10); codes.append((await api(pg, 'GET', f'/accounting/bills/{b}'))['body']['code'])
            except Exception as e: codes.append(f'refused ({e.__class__.__name__})'); await shot('02_dup_refused')
        await pg.goto(BASE + '/accounting/bills'); await pg.wait_for_timeout(1500); await shot('02_dup_list', False)
        note('2 same invoice number twice', codes)

        # 3 + 12. Pay the last bill: accounts offered, pay from 1300 Inventory dated before the bill
        last = b
        await pg.goto(BASE + f'/accounting/bills/{last}')
        await pg.get_by_role('button', name='Record a payment').click()
        pd = pg.get_by_role('dialog')
        opts = await pd.locator('select').first.evaluate("s => [...s.options].map(o => o.text.trim())")
        note('3 pay-from accounts offered (sample)', [o for o in opts if re.match(r'^(1300|1590|1250|1110|1120|1130)', o)])
        await pick(pd.locator('select').first, '1300')
        await pd.get_by_label('Date').fill('2026-11-20')
        await shot('03_pay_from_inventory', False)
        await pd.get_by_role('button', name=re.compile('Record|Pay|Save')).last.click()
        await pg.wait_for_timeout(2000); await shot('03_paid')
        d = (await api(pg, 'GET', f'/accounting/bills/{last}'))['body']
        note('3+12 paid from 1300 Inventory on 2026-11-20 (bill dated today)', f"paid={d.get('paid')} status={d.get('status')}")

        async def step(name, coro):
            try: await coro
            except Exception as e:
                note(name, f'STEP FAILED: {e.__class__.__name__}: {str(e)[:120]}'); await shot('fail_' + name.split()[0])
                await pg.keyboard.press('Escape')
        async def s18():
            await pg.goto(BASE + f'/accounting/bills/{b1}')
            await pg.get_by_role('button', name='Cancel bill').click()
            await pg.wait_for_timeout(800); await shot('18_cancel_message', False)
            note('18 cancel message', (await pg.get_by_role('dialog').inner_text())[:200])
            await pg.get_by_role('dialog').get_by_role('button', name='Cancel').first.click()

        await step('18 cancel message', s18())

        # 4. Transfer more than petty cash holds
        async def sec1():
            tb = (await api(pg, 'GET', '/accounting/reports/trial-balance?to=' + today))['body']
            await pg.goto(BASE + '/accounting/transfers')
            await pg.get_by_role('button', name='Move money').click()
            td = pg.get_by_role('dialog')
            sels = td.locator('select')
            await pick(sels.nth(0), '1120'); await pick(sels.nth(1), '1130')
            await td.get_by_label('Amount moved').fill('5000000')
            await td.get_by_label('Date').fill(today)
            await shot('22_move_money_window', False)
            await td.get_by_role('button', name=re.compile('Record|Move|Save')).last.click()
            await pg.wait_for_timeout(2000); await shot('04_transfer')
            trs = (await api(pg, 'GET', '/accounting/transfers'))['body']['data'][:1]
            note('4 transfer 5,000,000 out of petty cash', [(t.get('code'), t.get('amount'), t.get('status')) for t in trs])

        await step('4. Transfer more than petty cash holds', sec1())

        # 9 + 10. Journal dated 2030, receivables line without a client
        async def sec2():
            async def journal(date, lines, memo):
                await pg.goto(BASE + '/accounting/journals/new')
                await pg.wait_for_function("document.querySelectorAll('tbody tr select option').length > 20")
                await pg.get_by_label('Date').first.fill(date)
                await pg.get_by_label('Description').first.fill(memo)
                rows = pg.locator('tbody tr')
                for i, (code, dr, cr) in enumerate(lines):
                    if i >= 2: await pg.get_by_role('button', name='Add a line').click()
                    r = rows.nth(i)
                    await pick(r.locator('select').first, code)
                    if dr: await r.locator('input[type=number]').nth(0).fill(dr)
                    if cr: await r.locator('input[type=number]').nth(1).fill(cr)
                await pg.get_by_role('button', name='Post entry').click()
                await pg.wait_for_url(re.compile(r'/accounting/journals/[0-9a-f-]{36}$'), timeout=8000)
                return pg.url.rsplit('/', 1)[1]
            S['je'] = je = await journal('2030-12-31', [('6400', '100', ''), ('1130', '', '100')], 'QA-LOCAL future entry')
            await pg.wait_for_timeout(1000); await shot('09_future_entry')
            note('9 entry dated 2030-12-31 posted', (await api(pg, 'GET', f'/accounting/journals/{je}'))['body'].get('code'))
            ar = await journal(today, [('1200', '50', ''), ('1130', '', '50')], 'QA-LOCAL receivable without client')
            await pg.wait_for_timeout(1000); await shot('10_receivable_no_party')
            note('10 receivables line without client posted', (await api(pg, 'GET', f'/accounting/journals/{ar}'))['body'].get('code'))

        await step('9 + 10. Journal dated 2030, receivable', sec2())

        # 5. Reverse the 2030 entry today
        async def sec3():
            await pg.goto(BASE + f"/accounting/journals/{S['je']}")
            await pg.get_by_role('button', name=re.compile('Reverse')).click()
            await pg.wait_for_timeout(800); await shot('05_reverse_dialog', False)
            rd = pg.get_by_role('dialog')
            await rd.get_by_role('button', name=re.compile('Reverse|OK|Confirm')).last.click()
            await pg.wait_for_timeout(2000); await shot('05_reversed')
            rev = (await api(pg, 'GET', f'/accounting/journals?q=QA-LOCAL'))['body']['data']
            note('5 reversal of a 2030 entry', [(x['code'], x['date']) for x in rev][:4])

        await step('5. Reverse the 2030 entry today', sec3())

        # 19. A journal entry that doesn't exist
        async def sec4():
            for bad in ['00000000-0000-0000-0000-000000000000', 'not-an-id']:
                await pg.goto(BASE + f'/accounting/journals/{bad}'); await pg.wait_for_timeout(4000)
                await shot(f'19_missing_{bad[:3]}', False)
            r404 = await api(pg, 'GET', '/accounting/journals/not-an-id')
            note('19 missing entry API', (r404['status'], str(r404['body'])[:160]))

        await step("19. A journal entry that doesn't exist", sec4())

        # 6. December profit: overview vs P&L
        async def sec5():
            ov = (await api(pg, 'GET', '/accounting/overview'))['body']
            pl = (await api(pg, 'GET', f'/accounting/reports/profit-loss?from=2026-12-01&to={today}'))['body']
            plm = (await api(pg, 'GET', '/accounting/reports/profit-loss?from=2026-12-01&to=2026-12-31'))['body']
            await pg.goto(BASE + '/accounting'); await pg.wait_for_timeout(2500); await shot('06_overview')
            note('6 December profit', {'overview': [m for m in ov.get('months', []) if m['month'] == '2026-12'], 'P&L to today': pl.get('profit'), 'P&L whole month': plm.get('profit')})

        await step('6. December profit: overview vs P&L', sec5())

        # 7, 13, 14, 15, 16 figures, and 11 supplier list vs ledger
        await pg.goto(BASE + '/accounting/reports?report=vat'); await pg.wait_for_timeout(2500); await shot('13_vat_return')
        print('ERRORS', errs)
        json.dump(R, open(f'{OUT}/qa_results.json', 'w'), indent=1, default=str)
        await br.close()

if __name__ == '__main__':
    asyncio.run(main())
