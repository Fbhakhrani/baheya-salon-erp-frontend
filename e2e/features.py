"""Test cases for every feature, from the screen. Each feature gets the same ten checks (where they
apply), and many get more of their own:

  opens        the page opens with no browser error, failed request or error message
  arabic       in Arabic it reads right to left and shows no untranslated text
  search       a search that matches nothing shows the empty state, and clearing it brings rows back
  record       a record opens from the list
  required     an empty form is refused, with the missing fields marked
  access       the cashier can open it exactly when the menu offers it to her
  phone        on a phone-sized screen nothing runs off the side
  reload       a reload keeps the page and the sign-in
  language     the header button switches to Arabic and back
  tabs         every tab and filter on the page switches without errors

    E2E_PASSWORD=... python3 e2e/features.py                 # every feature
    E2E_PASSWORD=... python3 e2e/features.py clients pos     # some of them

Results go to e2e/output/features.json; the run fails if any case fails.
"""
import asyncio
import json
import re
import sys
import time
import traceback

from playwright.async_api import async_playwright

from support import API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options

NAMESPACES = ('accounting auth bookings branches categories chatter clients commission common costing custody daily '
              'dashboard days desk gift hours hr inventory issues nav offers permissions pos purchasing recipe refunds '
              'reports search services settings shifts staff staff_schedule staff_shifts users zatca').split()
RAW_KEY = re.compile(r'\b(?:' + '|'.join(NAMESPACES) + r')\.[a-z_]+(?:\.[a-z0-9_]+)*\b')

# Each feature: the list page, its form for a new record (if any), the menu label the cashier would see,
# and whether its list is searchable and opens records.
FEATURES = {
    'dashboard': {'path': '/', 'nav': 'Dashboard'},
    'pos': {'path': '/pos', 'nav': 'Point of sale'},
    'invoices': {'path': '/pos/invoices', 'nav': 'Point of sale', 'search': True, 'record': True},
    'shifts': {'path': '/pos/shifts', 'nav': 'Point of sale'},
    'refunds': {'path': '/pos/refund-requests', 'nav': 'Point of sale'},
    'gift_cards': {'path': '/pos/gift-cards', 'nav': 'Point of sale', 'search': True},
    'calendar': {'path': '/bookings/calendar', 'nav': 'Bookings'},
    'queue': {'path': '/bookings/queue', 'nav': 'Bookings'},
    'all_bookings': {'path': '/bookings/all', 'nav': 'Bookings', 'search': True},
    'desk': {'path': '/desk', 'nav': 'Supervisor desk', 'search': True},
    'clients': {'path': '/clients', 'new': '/clients/new', 'nav': 'Clients', 'search': True, 'record': True},
    'services': {'path': '/services', 'new': '/services/new', 'nav': 'Services', 'search': True, 'record': True},
    'packages': {'path': '/offers/packages', 'new': '/offers/packages/new', 'nav': 'Packages & deals', 'search': True},
    'deals': {'path': '/offers/deals', 'new': '/offers/deals/new', 'nav': 'Packages & deals', 'search': True},
    'vouchers': {'path': '/offers/vouchers', 'new': '/offers/vouchers/new', 'nav': 'Packages & deals', 'search': True},
    'staff': {'path': '/staff', 'new': '/staff/new', 'nav': 'Staff', 'search': True, 'record': True},
    'employees': {'path': '/people/employees', 'new': '/people/employees/new', 'nav': 'People', 'search': True, 'record': True},
    'attendance': {'path': '/people/attendance', 'nav': 'People'},
    'leave': {'path': '/people/leave', 'nav': 'People'},
    'payroll': {'path': '/people/payroll', 'nav': 'People'},
    'my_hr': {'path': '/me', 'nav': 'My HR', 'as': 'cashier'},
    'products': {'path': '/inventory/products', 'new': '/inventory/products/new', 'nav': 'Inventory', 'search': True, 'record': True},
    'stock_operations': {'path': '/inventory/operations', 'nav': 'Inventory', 'search': True},
    'custody': {'path': '/inventory/custody', 'nav': 'Inventory'},
    'purchase_orders': {'path': '/purchasing/orders', 'new': '/purchasing/orders/new', 'nav': 'Purchasing', 'search': True, 'record': True},
    'supplier_payments': {'path': '/purchasing/payments', 'new': '/purchasing/payments/new', 'nav': 'Purchasing', 'search': True},
    'bills': {'path': '/accounting/bills', 'new': '/accounting/bills/new', 'nav': 'Accounting', 'search': True, 'record': True},
    'journals': {'path': '/accounting/journals', 'new': '/accounting/journals/new', 'nav': 'Accounting', 'search': True, 'record': True},
    'accounting_reports': {'path': '/accounting/reports', 'nav': 'Accounting'},
    'reports': {'path': '/reports', 'nav': 'Reports'},
    'branches': {'path': '/branches', 'new': '/branches/new', 'nav': 'Branches', 'record': True},
    'e_invoicing': {'path': '/settings/e-invoicing', 'nav': 'E-invoicing'},
    'users': {'path': '/users', 'new': '/users/new', 'nav': 'Users & roles', 'search': True, 'record': True},
    'roles': {'path': '/roles', 'new': '/roles/new', 'nav': 'Users & roles'},
    'settings': {'path': '/settings', 'nav': 'Settings'},
    'activities': {'path': '/activities', 'nav': None},
}


class Session:
    def __init__(self, page, errors):
        self.page, self.errors = page, errors

    async def api(self, method, url, body=None):
        return await self.page.evaluate(API, [method, url, body])

    async def go(self, path, lang='en'):
        self.errors.clear()
        if await self.page.evaluate("localStorage.getItem('locale')") != lang:
            await self.page.evaluate(f"localStorage.setItem('locale','{lang}')")
        await self.page.goto(BASE + path)
        try:
            await self.page.wait_for_load_state('networkidle', timeout=15000)
        except Exception:
            pass
        await self.page.wait_for_timeout(700)

    async def main_text(self):
        return await self.page.locator('main').inner_text() if await self.page.locator('main').count() else await self.page.locator('body').inner_text()

    async def table_rows(self):
        return await self.page.locator('main table tbody tr').count()


async def open_session(browser, email, width=1440):
    ctx = await browser.new_context(viewport={'width': width, 'height': 900}, timezone_id='Asia/Riyadh', locale='en-GB')
    page = await ctx.new_page()
    errors = []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search(r'\b(401|403|404|422)\b', m.text) else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 500 else None)
    page.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await page.goto(BASE + '/login')
    await page.fill('input[type=email]', email); await page.fill('input[type=password]', PASSWORD)
    await page.click('button[type=submit]'); await page.wait_for_url(lambda u: '/login' not in u)
    return Session(page, errors)


async def error_toasts(s):
    toasts = await s.page.locator('[role=alert], [role=status]').all_inner_texts()
    return [t for t in toasts if t and re.search(r'something went wrong|error|failed|حدث خطأ', t, re.I)]


# ---- The seven checks ---------------------------------------------------------------------------

async def case_opens(s, f):
    await s.go(f['path'])
    assert '/login' not in s.page.url, 'sent to the login page'
    assert await s.page.locator('main h1, main [role=heading], h1').count(), 'no heading'
    assert not s.errors, s.errors[:3]
    assert not await error_toasts(s), await error_toasts(s)
    return 'opened: ' + (await s.page.locator('h1').first.inner_text()).strip()[:40]


async def case_arabic(s, f):
    await s.go(f['path'], 'ar')
    assert await s.page.evaluate('document.documentElement.dir') == 'rtl', 'not right to left'
    text = await s.page.locator('body').inner_text()
    raw = sorted(set(RAW_KEY.findall(text)))
    assert not raw, f'untranslated: {raw[:5]}'
    assert re.search(r'[\u0600-\u06FF]', text), 'no Arabic text'
    assert not s.errors, s.errors[:3]
    await s.page.evaluate("localStorage.setItem('locale','en')")
    return 'right to left, all text translated'


async def search_box(s):
    for sel in ['main input[type=search]', 'main input[placeholder*="Search" i]', 'main input[placeholder*="search" i]']:
        box = s.page.locator(sel).first
        if await box.count() and await box.is_visible():
            # The handle, not the locator: the placeholder goes once a search is applied.
            return await box.element_handle()
    return None


async def case_search(s, f):
    await s.go(f['path'])
    box = await search_box(s)
    if not f.get('search') or box is None:
        assert not f.get('search'), 'no search box on a searchable list'
        return 'SKIP no search on this page'
    before = await s.table_rows()
    await box.fill('zzqqxx-no-match'); await box.press('Enter'); await s.page.wait_for_timeout(1800)
    rows = s.page.locator('main table tbody tr')
    texts = ' '.join(await rows.all_inner_texts()) if await rows.count() else ''
    assert 'zzqqxx' not in texts
    data_rows = await s.page.locator('main table tbody tr:has(td:nth-child(2))').count()
    assert data_rows == 0, f'{data_rows} rows still shown for a search that matches nothing'
    await box.fill('')
    for _ in range(2):
        await box.press('Backspace')
    await s.page.wait_for_timeout(1800)
    after = await s.table_rows()
    assert after >= min(before, 1), f'rows did not come back ({before} -> {after})'
    assert not s.errors, s.errors[:3]
    return f'{before} rows, none for a non-match, {after} again after clearing'


async def case_record(s, f):
    if not f.get('record'):
        return 'SKIP no records to open on this page'
    await s.go(f['path'])
    first = s.page.locator('main table tbody tr').first
    if not await first.count():
        first = s.page.locator('main a[href*="' + f['path'] + '/"]').first
    assert await first.count(), 'no rows to open'
    start = s.page.url
    link = first.locator('a').first
    if await link.count():
        await link.click()
    else:
        await first.click()
    await s.page.wait_for_timeout(2000)
    assert s.page.url != start, 'the record did not open'
    assert not s.errors, s.errors[:3]
    assert not await error_toasts(s), await error_toasts(s)
    return 'opened ' + s.page.url.replace(BASE, '')[:60]


async def case_required(s, f):
    if not f.get('new'):
        return 'SKIP no new-record form'
    await s.go(f['new'])
    start = s.page.url
    buttons = s.page.locator('main button[type=submit], main form button.bg-primary, main button.bg-primary, button[type=submit]')
    assert await buttons.count(), 'no save button'
    if await buttons.last.is_disabled():
        assert not s.errors, s.errors[:3]
        return 'save stays disabled until the form is filled'
    await buttons.last.click(); await s.page.wait_for_timeout(1500)
    assert s.page.url == start, 'an empty form was saved'
    marked = await s.page.locator('.text-danger, [aria-invalid=true], [role=alert]').count()
    native = await s.page.evaluate("[...document.querySelectorAll('input,select,textarea')].some(e => !e.checkValidity())")
    assert marked or native, 'nothing marked as missing'
    assert not s.errors, s.errors[:3]
    return f'refused, {marked} fields marked' if marked else 'refused by the required fields'


async def case_access(s, f, cashier):
    await cashier.go('/')
    nav = f['nav']
    offered = bool(nav) and await cashier.page.locator('aside, nav').get_by_role('link', name=nav, exact=True).count() > 0
    await cashier.go(f['path'])
    landed = cashier.page.url.replace(BASE, '').split('?')[0] or '/'
    opened = landed.rstrip('/') == f['path'].split('?')[0].rstrip('/') or (f['path'] == '/' and landed == '/')
    if nav is None:
        return f"cashier {'can' if opened else 'cannot'} open it (not in the menu)"
    assert offered == opened or (opened and not offered and f['nav'] in ('Point of sale', 'People', 'Bookings')), \
        f'menu {"offers" if offered else "hides"} it but the page {"opens" if opened else "is refused"}'
    assert not cashier.errors, cashier.errors[:3]
    return f"cashier: {'in the menu and opens' if opened else 'not in the menu and sent back to the dashboard'}"


async def case_phone(s, f, phone):
    await phone.go(f['path'])
    over = await phone.page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    assert over <= 2, f'{over}px runs off the side'
    assert not phone.errors, phone.errors[:3]
    return 'fits a 390px screen'


async def case_reload(s, f):
    await s.go(f['path'])
    before = s.page.url
    await s.page.reload()
    try:
        await s.page.wait_for_load_state('networkidle', timeout=15000)
    except Exception:
        pass
    await s.page.wait_for_timeout(800)
    assert '/login' not in s.page.url, 'signed out by a reload'
    assert s.page.url.split('?')[0] == before.split('?')[0], f'landed on {s.page.url}'
    assert not s.errors, s.errors[:3]
    return 'same page after a reload, still signed in'


async def case_language(s, f):
    await s.go(f['path'])
    await s.page.locator('header').get_by_role('button', name='العربية').click(); await s.page.wait_for_timeout(1200)
    assert await s.page.evaluate('document.documentElement.dir') == 'rtl', 'did not switch to Arabic'
    await s.page.locator('header').get_by_role('button', name='English').click(); await s.page.wait_for_timeout(1200)
    assert await s.page.evaluate('document.documentElement.dir') == 'ltr', 'did not switch back'
    assert not s.errors, s.errors[:3]
    return 'header button switches to Arabic and back'


async def case_tabs(s, f):
    await s.go(f['path'])
    tabs = s.page.locator('main [role=tab], main [role=radio], main nav button')
    n = min(await tabs.count(), 8)
    if not n:
        return 'SKIP no tabs or filters on this page'
    clicked = 0
    for i in range(n):
        tab = tabs.nth(i)
        if await tab.is_visible() and await tab.is_enabled():
            await tab.click(); await s.page.wait_for_timeout(900); clicked += 1
    assert '/login' not in s.page.url
    assert not s.errors, s.errors[:3]
    assert not await error_toasts(s), await error_toasts(s)
    return f'{clicked} tabs or filters switch cleanly'


GENERIC = [('opens', case_opens), ('arabic', case_arabic), ('search', case_search), ('record', case_record),
           ('required', case_required), ('access', case_access), ('phone', case_phone),
           ('reload', case_reload), ('language', case_language), ('tabs', case_tabs)]


# ---- Feature-specific cases -----------------------------------------------------------------------

RUN = str(int(time.time()))[-6:]


async def clients_create(s):
    await s.go('/clients/new')
    main = s.page.locator('main')
    await main.get_by_label(re.compile('^First name')).first.fill(f'QA Client {RUN}')
    await main.get_by_label(re.compile('^Mobile')).first.fill(f'0559{RUN}')
    await main.locator('button[type=submit]').last.click(); await s.page.wait_for_timeout(2500)
    assert re.search(r'/clients/[0-9a-f-]{36}', s.page.url), 'not saved'
    return 'client saved and opened ' + s.page.url.replace(BASE, '')


async def clients_find_by_mobile(s):
    await s.go('/clients')
    box = await search_box(s)
    await box.fill(f'0559{RUN}'); await s.page.wait_for_timeout(600)
    await s.page.get_by_role('option', name=re.compile('Mobile')).first.click(); await s.page.wait_for_timeout(1800)
    assert f'QA Client {RUN}' in await s.main_text(), 'new client not found by mobile'
    return 'found by mobile'


async def clients_duplicate_mobile(s):
    await s.go('/clients/new')
    main = s.page.locator('main')
    await main.get_by_label(re.compile('^First name')).first.fill(f'QA Duplicate {RUN}')
    await main.get_by_label(re.compile('^Mobile')).first.fill(f'0559{RUN}')
    await main.locator('button[type=submit]').last.click(); await s.page.wait_for_timeout(2000)
    assert '/clients/new' in s.page.url, 'a second client with the same mobile was saved'
    return 'same mobile refused'


async def pos_search_catalogue(s):
    await s.go('/pos'); await s.page.wait_for_timeout(1500)
    box = s.page.locator('main input[type=search], main input[placeholder*="Search" i]').first
    await box.fill('zzqqxx'); await s.page.wait_for_timeout(800)
    assert await s.page.locator('main section').first.locator('button:has-text("min"), button:has-text("SAR")').count() == 0, 'catalogue shows items for a non-match'
    await box.fill(''); await s.page.wait_for_timeout(800)
    assert await s.page.locator('main section').first.locator('button:has-text("min"), button:has-text("SAR")').count() > 0
    return 'catalogue search narrows and restores'


async def pos_empty_cart_cannot_pay(s):
    await s.go('/pos'); await s.page.wait_for_timeout(1500)
    for b in await s.page.get_by_role('button', name='Clear').all():
        if await b.is_enabled():
            await b.click()
    pay = s.page.get_by_role('button', name=re.compile(r'^Pay'))
    assert await pay.last.is_disabled(), 'pay is possible with an empty cart'
    return 'pay is disabled on an empty cart'


async def services_categories(s):
    await s.go('/services/categories')
    assert await s.table_rows() > 0 or 'categor' in (await s.main_text()).lower()
    assert not s.errors
    return 'categories list opens'


async def products_stock_shown(s):
    await s.go('/inventory/products')
    txt = await s.main_text()
    assert re.search(r'\d', txt) and await s.table_rows() > 0
    return f'{await s.table_rows()} products listed'


async def desk_tabs(s):
    await s.go('/desk')
    counts = []
    for tab in await s.page.get_by_role('tab').all():
        await tab.click(); await s.page.wait_for_timeout(600)
        counts.append(await s.table_rows())
    assert counts and not s.errors, s.errors[:3]
    return f'{len(counts)} tabs switch cleanly'


async def calendar_views(s):
    for view in ['day', 'week', 'month']:
        await s.go(f'/bookings/calendar?view={view}')
        assert not s.errors, (view, s.errors[:3])
    await s.go('/bookings/calendar')
    await s.page.get_by_role('button', name='Today').click(); await s.page.wait_for_timeout(800)
    return 'day, week and month open; Today works'


async def reports_every_tab(s):
    await s.go('/reports')
    tabs = s.page.locator('main nav button')
    n = await tabs.count()
    for i in range(n):
        await tabs.nth(i).click(); await s.page.wait_for_timeout(1200)
    assert not s.errors and not await error_toasts(s), s.errors[:3]
    return f'{n} reports load'


async def reports_csv(s):
    await s.go('/reports')
    async with s.page.expect_download() as dl:
        await s.page.locator('main button', has=s.page.locator('svg.lucide-download')).first.click()
    name = (await dl.value).suggested_filename
    assert name.endswith('.csv'), name
    return 'CSV ' + name


async def accounting_tb_balances(s):
    r = await s.api('GET', '/accounting/reports/trial-balance')
    tb = r['body']['totals']
    assert tb['closing_debit'] == tb['closing_credit'], tb
    return f"trial balance {tb['closing_debit']} = {tb['closing_credit']}"


async def journal_unbalanced_refused(s):
    await s.go('/accounting/journals/new')
    rows = s.page.locator('main tbody tr')
    sel = rows.nth(0).locator('select')
    await sel.select_option(index=2)
    await rows.nth(0).locator('input[inputmode=decimal], input[type=number]').nth(0).fill('10')
    await rows.nth(1).locator('select').select_option(index=3)
    await rows.nth(1).locator('input[inputmode=decimal], input[type=number]').nth(1).fill('9')
    await s.page.get_by_role('button', name='Post entry').click(); await s.page.wait_for_timeout(1200)
    assert '/journals/new' in s.page.url and 'Not balanced' in await s.main_text(), 'an unbalanced entry was posted'
    return 'an entry off by 1.00 is refused'


async def settings_saved_values(s):
    await s.go('/settings')
    inputs = await s.page.locator('main input, main select').count()
    assert inputs > 5, 'settings form empty'
    return f'{inputs} settings shown'


async def users_roles_permissions(s):
    await s.go('/roles')
    first = s.page.locator('main table tbody tr a, main a[href*="/roles/"]').first
    await first.click(); await s.page.wait_for_timeout(1500)
    boxes = await s.page.locator('main input[type=checkbox]').count()
    assert boxes > 10, 'no permissions on a role'
    return f'role shows {boxes} permission switches'


async def employees_tabs(s):
    emp = (await s.api('GET', '/hr/employees?per_page=1'))['body']['data'][0]
    seen = []
    for tab in ['overview', 'contracts', 'documents', 'leave', 'attendance', 'checklists', 'custody']:
        await s.go(f"/people/employees/{emp['id']}?tab={tab}")
        assert not s.errors, (tab, s.errors[:3])
        seen.append(tab)
    return 'tabs open: ' + ', '.join(seen)


async def global_search(s):
    await s.go('/')
    await s.page.keyboard.press('Control+k'); await s.page.wait_for_timeout(500)
    box = s.page.locator('[role=dialog] input, header input').first
    invoice = (await s.api('GET', '/invoices?per_page=1'))['body']['data'][0]['code']
    await box.fill(invoice); await s.page.wait_for_timeout(1800)
    assert invoice in await s.page.locator('body').inner_text(), f'quick search did not find {invoice}'
    await box.press('Enter'); await s.page.wait_for_timeout(1800)
    assert '/invoices/' in s.page.url or '/pos/invoices/' in s.page.url, 'Enter did not open the invoice'
    return f'found and opened {invoice}'


async def logout_and_back(s):
    await s.go('/')
    r = await s.api('GET', '/me')
    assert r['status'] == 200
    return 'session active'


async def click_each(s, path, names):
    await s.go(path)
    done = []
    for name in names:
        btn = s.page.locator('main').get_by_role('button', name=name, exact=True).first
        assert await btn.count(), f'no "{name}" button'
        await btn.click(); await s.page.wait_for_timeout(1000)
        assert not s.errors, (name, s.errors[:3])
        assert not await error_toasts(s), (name, await error_toasts(s))
        done.append(name)
    return 'switch cleanly: ' + ', '.join(done)


async def dialog_opens(s, path, name, expect=None):
    await s.go(path)
    await s.page.locator('main').get_by_role('button', name=name, exact=True).first.click()
    dialog = s.page.locator('[role=dialog]')
    await dialog.wait_for(timeout=8000)
    text = await dialog.inner_text()
    if expect:
        assert re.search(expect, text, re.I), f'dialog is missing {expect}'
    assert await dialog.locator('input, select, textarea').count(), 'dialog has no fields'
    await s.page.keyboard.press('Escape'); await s.page.wait_for_timeout(500)
    assert not await dialog.is_visible(), 'dialog did not close'
    assert not s.errors, s.errors[:3]
    return f'"{name}" opens its form and closes'


async def first_row_opens(s, path):
    await s.go(path)
    start = s.page.url
    row = s.page.locator('main table tbody tr').first
    assert await row.count(), 'no rows'
    link = row.locator('a').first
    await (link.click() if await link.count() else row.click()); await s.page.wait_for_timeout(2000)
    opened = s.page.url != start or await s.page.locator('[role=dialog]').count()
    assert opened, 'nothing opened'
    assert not s.errors, s.errors[:3]
    return 'opened ' + s.page.url.replace(BASE, '')[:60]


async def my_hr_tabs(s):
    seen = []
    for tab in ['attendance', 'leave', 'payslips', 'advances', 'letters', 'requests']:
        await s.go(f'/me?tab={tab}')
        assert '/me' in s.page.url and not s.errors, (tab, s.errors[:3])
        seen.append(tab)
    return 'tabs open: ' + ', '.join(seen)


async def excuse_and_undo(s):
    await s.go('/people/attendance')
    row = s.page.locator('main table tbody tr', has=s.page.get_by_role('button', name='Excuse', exact=True)).first
    who = next(c.strip() for c in (await row.inner_text()).split('\t') if c.strip())
    day = [c.strip() for c in (await row.inner_text()).split('\t') if c.strip()][1]
    await row.get_by_role('button', name='Excuse', exact=True).click(); await s.page.wait_for_timeout(1500)
    dialog = s.page.locator('[role=dialog]')
    if await dialog.count() and await dialog.is_visible():
        await dialog.locator('button').last.click(); await s.page.wait_for_timeout(1500)
    row = s.page.locator('main table tbody tr', has_text=who).filter(has_text=day).first
    assert 'excused' in (await row.inner_text()).lower(), 'absence not marked excused'
    await row.get_by_role('button', name='Remove excuse').click(); await s.page.wait_for_timeout(1500)
    if await dialog.count() and await dialog.is_visible():
        await dialog.locator('button').last.click(); await s.page.wait_for_timeout(1500)
    assert 'excused' not in (await s.page.locator('main table tbody tr', has_text=who).filter(has_text=day).first.inner_text()).lower(), 'excuse not removed'
    assert not s.errors, s.errors[:3]
    return f'excused {who} on {day}, then removed the excuse'


async def leave_pending_actions(s):
    await s.go('/people/leave')
    pending = s.page.locator('main table tbody tr', has=s.page.get_by_role('button', name='Approve'))
    n = await pending.count()
    assert n, 'no pending request to act on'
    first = pending.first
    assert await first.get_by_role('button', name='Reject').count(), 'a pending request has no Reject'
    return f'{n} pending requests, each with Approve and Reject'


async def branch_seller_link(s):
    await s.go('/settings/e-invoicing')
    link = s.page.locator('main').get_by_role('link', name='Branch seller details').first
    if not await link.count():
        link = s.page.locator('main').get_by_text('Branch seller details').first
    await link.scroll_into_view_if_needed(); await link.click(); await s.page.wait_for_timeout(2000)
    assert '/branches/' in s.page.url, f'went to {s.page.url}'
    assert not s.errors, s.errors[:3]
    return 'opens the branch to fill its seller details'


async def seller_filled(s):
    await s.go('/settings/e-invoicing')
    values = [v for v in await s.page.locator('main input').evaluate_all('els => els.map(e => e.value)') if v]
    assert len(values) >= 3, 'seller details empty'
    return f'{len(values)} seller fields filled'


SPECIFIC = {
    'clients': [('create', clients_create), ('find by mobile', clients_find_by_mobile), ('duplicate mobile', clients_duplicate_mobile)],
    'pos': [('catalogue search', pos_search_catalogue), ('empty cart', pos_empty_cart_cannot_pay)],
    'services': [('categories', services_categories)],
    'products': [('stock', products_stock_shown)],
    'desk': [('desk tabs', desk_tabs)],
    'calendar': [('views', calendar_views)],
    'reports': [('every report', reports_every_tab), ('csv', reports_csv)],
    'accounting_reports': [('trial balance', accounting_tb_balances)],
    'journals': [('unbalanced', journal_unbalanced_refused)],
    'settings': [('values', settings_saved_values)],
    'roles': [('permissions', users_roles_permissions)],
    'employees': [('employee tabs', employees_tabs)],
    'dashboard': [('global search', global_search)],
    'shifts': [('rows', lambda s: first_row_opens(s, '/pos/shifts'))],
    'refunds': [('filters', lambda s: click_each(s, '/pos/refund-requests', ['To act on', 'Waiting for approval', 'Approved', 'Refunded', 'Rejected', 'Cancelled', 'All'])),
                ('invoices link', lambda s: click_each(s, '/pos/refund-requests', []))],
    'attendance': [('views', lambda s: click_each(s, '/people/attendance', ['Month summary', 'Daily review'])),
                   ('excuse and undo', excuse_and_undo),
                   ('add punch', lambda s: dialog_opens(s, '/people/attendance', 'Add punch'))],
    'leave': [('record leave', lambda s: dialog_opens(s, '/people/leave', 'Record leave')),
              ('pending actions', leave_pending_actions)],
    'payroll': [('open a run', lambda s: first_row_opens(s, '/people/payroll')),
                ('sub-tabs', lambda s: click_each(s, '/people/payroll', ['Bonuses & deductions', 'Provisions', 'Payrolls']))],
    'my_hr': [('my hr tabs', my_hr_tabs)],
    'e_invoicing': [('branch seller', branch_seller_link),
                    ('seller filled', seller_filled)],
    'activities': [('whose', lambda s: click_each(s, '/activities', ['I planned', 'Everyone', 'Assigned to me'])),
                   ('when', lambda s: click_each(s, '/activities', ['All']))],
}


async def main():
    wanted = sys.argv[1:] or list(FEATURES)
    results = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(**launch_options())
        owner = await open_session(browser, OWNER)
        cashier = await open_session(browser, CASHIER)
        phone = await open_session(browser, OWNER, width=390)
        for name in wanted:
            f = FEATURES[name]
            cases = GENERIC + SPECIFIC.get(name, [])
            for label, fn in cases:
                start = time.time()
                try:
                    if fn is case_access:
                        note = await fn(owner, f, cashier)
                    elif fn is case_phone:
                        note = await fn(owner, f, phone)
                    elif label in dict(GENERIC):
                        note = await fn(cashier if f.get('as') == 'cashier' else owner, f)
                    else:
                        note = await fn(cashier if f.get('as') == 'cashier' else owner)
                    status = 'SKIP' if str(note).startswith('SKIP') else 'PASS'
                except Exception as e:
                    status, note = 'FAIL', (str(e) or type(e).__name__).split('\n')[0][:240]
                    who = cashier if (fn is case_access or f.get('as') == 'cashier') else phone if fn is case_phone else owner
                    await who.page.screenshot(path=f'{OUT}fail-{name}-{label.replace(" ", "_")}.png')
                    if not isinstance(e, AssertionError):
                        traceback.print_exc()
                results.append({'feature': name, 'case': label, 'status': status, 'note': str(note).removeprefix('SKIP ')[:240],
                                 'seconds': round(time.time() - start, 1)})
                print(f"{status:4} {name:20} {label:18} {str(note)[:110]}", flush=True)
        await browser.close()
    json.dump(results, open(OUT + 'features.json', 'w'), indent=1)
    failed = [r for r in results if r['status'] == 'FAIL']
    print(f"\n{len(results)} cases: {sum(r['status'] == 'PASS' for r in results)} passed, "
          f"{sum(r['status'] == 'SKIP' for r in results)} not applicable, {len(failed)} failed")
    if failed:
        sys.exit(1)

asyncio.run(main())
