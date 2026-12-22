"""Settings → Online payments on the local copy: add a branch's Tabby keys, see them masked, test them."""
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
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER)
        await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]')
        await pg.wait_for_url(lambda u: '/login' not in u)

        await pg.goto(BASE + '/settings')
        await pg.get_by_role('link', name='Online payments').click()
        await pg.wait_for_selector('text=Card payments (Amazon Payment Services)')
        await pg.screenshot(path=f'{OUT}/gateways_list.png', full_page=True)

        card = pg.locator('section.border').filter(has=pg.locator('h3', has_text='Tabby')).first
        await card.get_by_role('button', name=re.compile('Add keys|Edit')).click()
        dlg = pg.get_by_role('dialog')
        await dlg.get_by_label('Public key').fill('pk_test_019ad42a-5f79-264f-bc56-0b93d6f3cf25')
        await dlg.get_by_label('Secret key').fill('sk_test_019ad42a-5f79-264f-bc56-0b941c169d34')
        await dlg.get_by_label('Your password').fill('wrong-one')
        await pg.screenshot(path=f'{OUT}/gateways_dialog.png')
        await dlg.get_by_role('button', name='Save').click()
        await dlg.get_by_text('The password is not correct.').wait_for()
        await dlg.get_by_label('Your password').fill(PASSWORD)
        await dlg.get_by_role('button', name='Save').click()
        await dlg.wait_for(state='detached')
        await card.get_by_text('On · test').wait_for()
        assert await card.get_by_text('••••9d34').count() == 1
        assert 'sk_test_019ad42a-5f79-264f-bc56-0b941c169d34' not in await pg.content()
        await card.get_by_role('button', name='Test connection').click()
        await card.locator('p.rounded-lg').wait_for(timeout=40000)
        print('test:', await card.locator('p.rounded-lg').inner_text())
        await pg.screenshot(path=f'{OUT}/gateways_saved.png', full_page=True)

        await pg.evaluate("localStorage.setItem('locale','ar')")
        await pg.reload()
        await pg.wait_for_selector('text=المدفوعات الإلكترونية')
        await pg.screenshot(path=f'{OUT}/gateways_ar.png', full_page=True)
        print('errors:', errors)
        await br.close()


asyncio.run(main())
