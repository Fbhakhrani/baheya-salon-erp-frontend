"""Finance QA 1.3, second pass: transfer overdraft (4), receivable without client (10), missing entry screens (19), overflow (22)."""
import asyncio, json, re
from playwright.async_api import async_playwright
from support import BASE, OUT, OWNER, PASSWORD, launch_options
from capacity import api
from finance_qa import pick

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        today = await pg.evaluate("new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date())")
        shot = lambda n, full=True: pg.screenshot(path=f'{OUT}/qa_{n}.png', full_page=full)

        # 4. Transfer far more than petty cash holds
        await pg.goto(BASE + '/accounting/transfers')
        await pg.get_by_role('button', name='Move money').first.click()
        td = pg.get_by_role('dialog')
        sels = td.locator('select')
        for i, name in ((0, 'Petty cash'), (1, 'Bank account')):
            await sels.nth(i).select_option(value=await sels.nth(i).evaluate("(s, n) => [...s.options].find((o) => o.text.includes(n)).value", name))
        frm = await sels.nth(0).evaluate("s => s.options[s.selectedIndex].text")
        await td.get_by_label('Amount moved').fill('5000000')
        await shot('04_transfer_form', False)
        await td.get_by_role('button', name='Record transfer').click()
        await pg.wait_for_timeout(2500); await shot('04_transfer_after', False)
        accts = (await api(pg, 'GET', '/accounting/transfers/accounts'))['body']
        accts = accts.get('data', accts) if isinstance(accts, dict) else accts
        petty = next((a for a in accts if 'Petty' in a.get('name_en', '')), {})
        print('4 petty cash before:', frm, '| after:', petty.get('balance'))

        # 10. Receivable line without a client
        await pg.goto(BASE + '/accounting/journals/new')
        await pg.wait_for_function("document.querySelectorAll('tbody tr select option').length > 20")
        await pg.get_by_label('Description').first.fill('QA-LOCAL receivable without client')
        rows = pg.locator('tbody tr')
        await pick(rows.nth(0).locator('select').first, '1210'); await rows.nth(0).locator('input[type=number]').nth(0).fill('50')
        await pick(rows.nth(1).locator('select').first, '1130'); await rows.nth(1).locator('input[type=number]').nth(1).fill('50')
        await pg.get_by_role('button', name='Post entry').click()
        try:
            await pg.wait_for_url(re.compile(r'/accounting/journals/[0-9a-f-]{36}$'), timeout=6000)
            await pg.wait_for_timeout(1000); await shot('10_receivable_no_party')
            print('10 posted without client:', pg.url.rsplit('/', 1)[1])
        except Exception:
            await shot('10_receivable_refused'); print('10 refused')

        # 19. Entry that doesn't exist
        for bad in ['00000000-0000-0000-0000-000000000000', 'not-an-id']:
            await pg.goto(BASE + f'/accounting/journals/{bad}'); await pg.wait_for_timeout(5000)
            await shot(f'19_missing_{bad[:3]}', False)
            print('19', bad[:8], '→', (await pg.locator('main').inner_text())[:150].replace('\n', ' | '))

        # 22. Bills page width
        await pg.goto(BASE + '/accounting/bills'); await pg.wait_for_timeout(2500); await shot('22_bills_page', False)
        print('22 bills page overflow px:', await pg.evaluate("document.querySelector('main').scrollWidth - document.querySelector('main').clientWidth"))
        await br.close()

asyncio.run(main())
