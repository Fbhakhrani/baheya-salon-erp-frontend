"""Screens of the 27 Dec QA fixes, on Development, with the QA records."""
import asyncio, json
from playwright.async_api import async_playwright
import os
from support import BASE, OUT as SHOTS, OWNER, PASSWORD, launch_options

OUT = os.path.join(SHOTS, 'qa27')
os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        pg = await br.new_page(viewport={'width': 1440, 'height': 900}, locale='en-GB', timezone_id='Asia/Riyadh')
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '/login')
        await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        api = lambda path: pg.evaluate("async (p) => { const r = await fetch('/api/v1' + p, {headers: {Accept: 'application/json'}, credentials: 'include'}); return [r.status, await r.json().catch(() => null)] }", path)
        sup = (await api('/purchasing/lookups'))[1]
        s = [x for x in (sup or {}).get('suppliers', []) if x['code'] == 'SUP-0005']
        out = {}
        if s:
            sid = s[0]['id']
            st = (await api(f'/purchasing/suppliers/{sid}/statement'))[1]
            oi = (await api(f'/purchasing/suppliers/{sid}/open-items'))
            out['statement_closing'] = st['closing']; out['open'] = oi[0], (oi[1] or {}).get('balance')
            await pg.goto(BASE + f'/purchasing/account?supplier={sid}'); await pg.wait_for_timeout(3000)
            await pg.screenshot(path=f'{OUT}/f01_supplier_account.png', full_page=True)
        vat = (await api('/accounting/reports/vat-return?from=2026-12-21&to=2026-12-21'))[1]
        out['vat_21dec'] = {k: vat.get(k) for k in ('purchases_standard', 'purchases_zero', 'purchases_standard_vat')}
        vat = (await api('/accounting/reports/vat-return?from=2026-12-23&to=2026-12-23'))[1]
        out['vat_23dec'] = {k: vat.get(k) for k in ('purchases_standard', 'purchases_zero')}
        await pg.goto(BASE + '/inventory'); await pg.wait_for_timeout(3000)
        await pg.screenshot(path=f'{OUT}/f07_operations.png')
        out['operations_rows'] = await pg.locator('tbody tr').count()
        print(json.dumps(out)); print('ERRORS', errs)
        await br.close()
asyncio.run(main())
