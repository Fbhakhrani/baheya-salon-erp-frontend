"""POS: choosing Tabby in Take payment, as the cashier does."""
import asyncio, re
from playwright.async_api import async_playwright
from support import BASE as B, OUT, OWNER, PASSWORD, launch_options


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(B + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)
        await pg.goto(B + '/pos')
        await pg.wait_for_selector('text=Walk-in', timeout=30000)
        await pg.wait_for_timeout(1500)
        clear = pg.get_by_role('button', name='Clear')
        if await clear.is_enabled():
            await clear.click(); await pg.wait_for_timeout(500)
        await pg.get_by_role('button', name='Products').first.click()
        await pg.wait_for_timeout(800)
        await pg.locator('section button:has-text("SAR"):enabled').first.click()
        await pg.wait_for_timeout(800)
        await pg.get_by_role('button', name=re.compile('^Pay ')).click()
        dlg = pg.get_by_role('dialog')
        await dlg.wait_for()
        await pg.wait_for_timeout(800)
        await dlg.screenshot(path=f'{OUT}/tp_1_open.png')
        await dlg.get_by_role('button', name='Tabby', exact=True).click()
        await pg.wait_for_timeout(500)
        await dlg.screenshot(path=f'{OUT}/tp_2_tabby.png')
        rows = await dlg.locator('li').all_inner_texts()
        print('rows after Tabby:', rows)
        await dlg.get_by_role('button', name='Tabby', exact=True).click()
        await pg.wait_for_timeout(500)
        print('rows after 2nd Tabby:', await dlg.locator('li').all_inner_texts())
        await dlg.screenshot(path=f'{OUT}/tp_3_again.png')
        print('errors', errs)
        await br.close()

asyncio.run(main())
