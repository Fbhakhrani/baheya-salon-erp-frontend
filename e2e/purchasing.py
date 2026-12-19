import asyncio, re, json, sys
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401
B = BASE; O = OUT + 'pu-'
async def login(br,email,lang=None):
    ctx=await br.new_context(viewport={'width':1440,'height':950}, timezone_id='Asia/Riyadh')
    pg=await ctx.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('response', lambda r: errs.append(f'{r.status} {r.url}') if r.status>=500 else None)
    await pg.goto(B+'/login'); await pg.fill('input[type=email]',email); await pg.fill('input[type=password]',PASSWORD)
    await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u:'/login' not in u); return pg, errs
async def api(pg, method, url, body=None):
    return await pg.evaluate("""async ([m,u,b]) => {
      const x = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/)||[])[1]||'');
      const r = await fetch('/api/v1'+u,{method:m,credentials:'include',headers:{'Content-Type':'application/json','Accept':'application/json','X-XSRF-TOKEN':x},body:b?JSON.stringify(b):undefined});
      return {status:r.status, body: await r.text()};
    }""", [method,url,body])
async def pick_product(pg, term):
    box=pg.locator('input[role=combobox]').last
    await box.click(); await box.fill(term); await pg.wait_for_timeout(900)
    await pg.locator('ul[role=listbox] li[role=option]').first.click(); await pg.wait_for_timeout(300)
async def select_label(pg, label, text):
    sel=pg.get_by_label(re.compile('^'+re.escape(label)+r'\s*\*?$')).first
    opts=await sel.locator('option').all_inner_texts()
    match=[o for o in opts if text in o]
    await sel.select_option(label=match[0]); await pg.wait_for_timeout(700)
def toast(txt): return [l for l in txt.split('\n') if re.search(r'posted|saved|made|approved|sent|set against|voided|closed',l,re.I)][:4]
async def main():
  async with async_playwright() as p:
    br=await p.chromium.launch(**launch_options())
    pg,errs=await login(br,OWNER)
    await pg.goto(B+'/dashboard'); await pg.wait_for_timeout(800)
    for n,(name,days) in enumerate([('QA Beauty Trading',30),('QA Fast Freight',15)]):
        r=await api(pg,'POST','/accounting/suppliers',{'name_en':name,'vat_number':'30000000000000'+str(3+n*0) ,'payment_days':days})
        print('supplier',name,r['status'], r['body'][:120] if r['status']>=300 else '')
        assert r['status'] in (200, 201), r
    # 1 Order
    await pg.goto(B+'/purchasing/orders/new'); await pg.wait_for_timeout(1500)
    await select_label(pg,'Supplier','QA Beauty Trading')
    await pick_product(pg,'Pastel'); await pick_product(pg,'Sugar Scrub')
    rows=pg.locator('tbody tr')
    q=rows.nth(0).locator('input[type=number]'); await q.nth(0).fill('10'); await q.nth(1).fill('20')
    q=rows.nth(1).locator('input[type=number]'); await q.nth(0).fill('4'); await q.nth(1).fill('50')
    await pg.screenshot(path=O+'01-order-new.png', full_page=True)
    await pg.get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1800)
    print('order url', pg.url, toast(await pg.locator('body').inner_text()))
    assert toast(await pg.locator('body').inner_text()), 'order not saved'
    await pg.get_by_role('button', name='Approve').click(); await pg.wait_for_timeout(1500)
    await pg.screenshot(path=O+'02-order-approved.png', full_page=True)
    order_url=pg.url
    # 2 Receive part
    await pg.get_by_role('link', name='Receive goods').first.click(); await pg.wait_for_timeout(2000)
    rows=pg.locator('tbody tr'); await rows.nth(0).locator('input[type=number]').nth(0).fill('6')
    await rows.nth(1).locator('input[type=number]').nth(0).fill('0')
    await pg.get_by_label('Supplier invoice no.').fill('INV-881')
    await pg.screenshot(path=O+'03-receive.png', full_page=True)
    await pg.get_by_role('button', name='Post receipt and bill').click(); await pg.wait_for_timeout(2500)
    print('receipt', pg.url, toast(await pg.locator('body').inner_text()))
    assert '/inventory/operations/' in pg.url, 'receipt not posted'
    await pg.screenshot(path=O+'04-receipt-doc.png', full_page=True)
    rc1=pg.url.rstrip('/').split('/')[-1]
    # over-receive validation
    await pg.goto(order_url); await pg.wait_for_timeout(1500)
    await pg.get_by_role('link', name='Receive goods').first.click(); await pg.wait_for_timeout(2000)
    rows=pg.locator('tbody tr'); await rows.nth(0).locator('input[type=number]').nth(0).fill('5')
    await pg.get_by_role('button', name='Post receipt and bill').click(); await pg.wait_for_timeout(1500)
    print('over-receive:', [l for l in (await pg.locator('body').inner_text()).split('\n') if 'still to come' in l.lower()][:2])
    assert 'Only 4 of this are still to come' in await pg.locator('body').inner_text(), 'over-receiving not stopped'
    await rows.nth(0).locator('input[type=number]').nth(0).fill('4')
    await pg.get_by_label('Supplier invoice no.').fill('INV-902')
    await pg.get_by_role('button', name='Post receipt and bill').click(); await pg.wait_for_timeout(2500)
    print('receipt2', toast(await pg.locator('body').inner_text()))
    assert any('posted' in t for t in toast(await pg.locator('body').inner_text())), 'second receipt not posted'
    await pg.goto(order_url); await pg.wait_for_timeout(1500)
    await pg.screenshot(path=O+'05-order-received.png', full_page=True)
    print('order status', [l for l in (await pg.locator('main').inner_text()).split('\n') if l in ('Received','Partly received','Approved')][:2])
    assert 'Received' in (await pg.locator('main').inner_text()).split('\n'), 'order not fully received'
    # 3 Pay both bills with one payment + advance
    await pg.goto(B+'/purchasing/payments/new'); await pg.wait_for_timeout(1500)
    await select_label(pg,'Supplier','QA Beauty Trading'); await pg.wait_for_timeout(1200)
    await pg.get_by_role('button', name='Pay all').click(); await pg.wait_for_timeout(300)
    amt=pg.get_by_label(re.compile(r'^Amount\s*\*?$')).first; v=await amt.input_value(); await amt.fill(str(round(float(v)+100,2)))
    await pg.get_by_label('Transfer / cheque no.').fill('TRF-77')
    await pg.screenshot(path=O+'06-payment-new.png', full_page=True)
    await pg.get_by_role('button', name='Post payment').click(); await pg.wait_for_timeout(2500)
    print('payment', pg.url, toast(await pg.locator('body').inner_text()))
    assert '/purchasing/payments/' in pg.url and not pg.url.endswith('/new'), 'payment not posted'
    await pg.screenshot(path=O+'07-payment.png', full_page=True)
    # 4 Return 1 from receipt 1 (bill paid -> debit note waits)
    await pg.goto(B+'/purchasing/return'); await pg.wait_for_timeout(1500)
    await select_label(pg,'Supplier','QA Beauty Trading'); await pg.wait_for_timeout(1200)
    rsel=pg.get_by_label('Returned from receipt'); opts=await rsel.locator('option').all_inner_texts(); print('receipts', opts)
    await rsel.select_option(index=len(opts)-1); await pg.wait_for_timeout(800)
    await pg.locator('tbody tr').nth(0).locator('input[type=number]').nth(0).fill('20')
    await pg.get_by_label(re.compile('^Reason for the return')).fill('QA damaged bottles')
    await pg.get_by_role('button', name='Post return and debit note').click(); await pg.wait_for_timeout(1500)
    print('over-return:', [l for l in (await pg.locator('body').inner_text()).split('\n') if 'came in' in l.lower()][:2])
    assert 'came in on the receipt' in await pg.locator('body').inner_text(), 'over-returning not stopped'
    await pg.locator('tbody tr').nth(0).locator('input[type=number]').nth(0).fill('1')
    await pg.screenshot(path=O+'08-return.png', full_page=True)
    await pg.get_by_role('button', name='Post return and debit note').click(); await pg.wait_for_timeout(2500)
    print('return', toast(await pg.locator('body').inner_text()))
    assert any('debit note' in t for t in toast(await pg.locator('body').inner_text())), 'return not posted'
    await pg.screenshot(path=O+'09-return-doc.png', full_page=True)
    # 5 New receipt without order -> bill; then set advance and debit note against it
    await pg.goto(B+'/purchasing/receive'); await pg.wait_for_timeout(1500)
    await select_label(pg,'Supplier','QA Beauty Trading')
    await pick_product(pg,'Pastel'); q=pg.locator('tbody tr').nth(0).locator('input[type=number]'); await q.nth(0).fill('5'); await q.nth(1).fill('20')
    await pg.get_by_role('button', name='Post receipt and bill').click(); await pg.wait_for_timeout(2500)
    print('receipt3', toast(await pg.locator('body').inner_text()))
    await pg.goto(B+'/purchasing/supplier-account'); await pg.wait_for_timeout(1500)
    await pg.locator('main select').first.select_option(label='QA Beauty Trading'); await pg.wait_for_timeout(1800)
    await pg.screenshot(path=O+'10-account-before.png', full_page=True)
    for i in range(2):
        b=pg.get_by_role('button', name='Set against a bill')
        if await b.count()==0: break
        await b.first.click(); await pg.wait_for_timeout(400)
        await pg.locator('form').get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1800)
        print('apply', toast(await pg.locator('body').inner_text()))
    await pg.screenshot(path=O+'11-account-after.png', full_page=True)
    print('balance', [l for l in (await pg.locator('main').inner_text()).split('\n') if re.match(r'^[\d,]+\.\d\d$',l)][:1])
    # 6 Landed cost on receipt 1
    await pg.goto(B+f'/inventory/operations/{rc1}'); await pg.wait_for_timeout(1500)
    await pg.get_by_role('link', name='Add landed cost').click(); await pg.wait_for_timeout(2000)
    await select_label(pg,'Charged by','QA Fast Freight')
    await pg.get_by_label(re.compile('^What for')).fill('QA freight from Jeddah'); await pg.get_by_label(re.compile('^Amount before VAT')).fill('60')
    await pg.screenshot(path=O+'12-landed-new.png', full_page=True)
    await pg.get_by_role('button', name='Post landed cost').click(); await pg.wait_for_timeout(2500)
    print('landed', pg.url, toast(await pg.locator('body').inner_text()))
    assert any('posted' in t for t in toast(await pg.locator('body').inner_text())), 'landed cost not posted'
    await pg.screenshot(path=O+'13-landed.png', full_page=True)
    # 7 Payment request by owner, approved by accounts, paid from request
    await pg.goto(B+'/purchasing/payment-requests/new'); await pg.wait_for_timeout(1500)
    await select_label(pg,'Supplier','QA Fast Freight'); await pg.wait_for_timeout(1200)
    cb=pg.locator('tbody input[type=checkbox]')
    print('freight bills', await cb.count())
    if await cb.count(): await cb.first.check()
    await pg.get_by_label('Why it is needed').fill('QA freight invoice due')
    await pg.get_by_role('button', name='Send request').click(); await pg.wait_for_timeout(2000)
    print('request', pg.url, toast(await pg.locator('body').inner_text()))
    assert any('sent for approval' in t for t in toast(await pg.locator('body').inner_text())), 'request not sent'
    req_url=pg.url
    acc,aerr=await login(br,ACCOUNTS)
    await acc.goto(req_url); await acc.wait_for_timeout(1500)
    await acc.get_by_role('button', name='Approve').click(); await acc.wait_for_timeout(1500)
    print('acc approve', toast(await acc.locator('body').inner_text()))
    await acc.get_by_role('link', name='Pay now').click(); await acc.wait_for_timeout(2500)
    await acc.screenshot(path=O+'14-pay-request.png', full_page=True)
    await acc.get_by_role('button', name='Post payment').click(); await acc.wait_for_timeout(2500)
    print('acc pay', acc.url, toast(await acc.locator('body').inner_text()))
    assert any('posted' in t for t in toast(await acc.locator('body').inner_text())), 'request not paid'
    await acc.goto(req_url); await acc.wait_for_timeout(1500)
    await acc.screenshot(path=O+'15-request-paid.png', full_page=True)
    # 8 Arabic views
    await pg.evaluate("localStorage.setItem('locale','ar')")
    for path,nm in [('/purchasing/orders','16-ar-orders'),('/purchasing/supplier-account','17-ar-account')]:
        await pg.goto(B+path); await pg.wait_for_timeout(1500); await pg.screenshot(path=O+nm+'.png', full_page=True)
    # Trial balance check
    r=await api(pg,'GET','/accounting/reports/trial-balance'); tb=json.loads(r['body'])['totals']; print('TB', tb['closing_debit'], tb['closing_credit'])
    assert tb['closing_debit'] == tb['closing_credit'], 'the trial balance does not balance'
    r=await api(pg,'GET','/accounting/accounts?date=2099-12-31'); b={a['key']:a['balance'] for a in json.loads(r['body'])['data'] if a['key']}
    print('grni', b.get('grni'), 'payable', b.get('payable'), 'inventory', b.get('inventory'))
    print('errors', errs, aerr)
    assert not errs and not aerr, (errs, aerr)
    print('PURCHASING FLOW OK')
    await br.close()
if __name__=="__main__": asyncio.run(main())
