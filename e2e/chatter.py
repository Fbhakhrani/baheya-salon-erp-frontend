"""The chatter of a record end to end on the local copy: a note with a mention and a file, an
activity planned, edited and marked done, files attached from the header and removed, a note
removed, and the timeline filters. Fails on any console error or a step that leaves no trace."""
import asyncio, time
RUN = str(int(time.time()))[-6:]
from playwright.async_api import async_playwright

from support import ACCOUNTS, API, BASE, CASHIER, OUT, OWNER, PASSWORD, launch_options  # noqa: F401
B = BASE


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(**launch_options())
        ctx = await br.new_context(viewport={'width': 1440, 'height': 1000}, timezone_id='Asia/Riyadh')
        pg = await ctx.new_page()
        errors = []
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '401' not in m.text and '422' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(B + '/login'); await pg.fill('input[type=email]', OWNER); await pg.fill('input[type=password]', PASSWORD)
        await pg.click('button[type=submit]'); await pg.wait_for_url(lambda u: '/login' not in u)
        api = lambda m, u, b=None: pg.evaluate(API, [m, u, b])
        cid = (await api('GET', '/clients?per_page=1'))['body']['data'][0]['id']
        await pg.goto(B + f'/clients/{cid}'); await pg.wait_for_timeout(2500)
        ch = pg.locator('#chatter')
        feed = lambda: api('GET', f'/chatter/client/{cid}')

        async def confirm():
            # The app's own confirm dialog.
            await pg.wait_for_timeout(400)
            btn = pg.locator('[role=dialog] button, [role=alertdialog] button').last
            await btn.click(); await pg.wait_for_timeout(1200)

        before = (await feed())['body']
        n_items, n_files = len(before['items']), len(before['attachments'])

        # A note with a mention and a file.
        await ch.get_by_role('button', name='Log note').click(); await pg.wait_for_timeout(400)
        ta = ch.locator('textarea'); await ta.click(); await ta.type('QA check of the notes. @Re'); await pg.wait_for_timeout(800)
        await pg.keyboard.press('Enter'); await ta.type('please review.')
        chips = await ch.get_by_text('qa-note.pdf').count()
        await ch.locator('input[type=file]').nth(1).set_input_files({'name': 'qa-note.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 qa'})
        assert await ch.get_by_text('qa-note.pdf').count() == chips + 1
        await ch.get_by_role('button', name='Post').click(); await pg.wait_for_timeout(1500)
        assert await ch.locator('textarea').count() == 0, 'composer stays open'
        mention = ch.locator('span.text-info', has_text='@Re')
        assert await mention.count() >= 1, 'mention not highlighted'
        f = (await feed())['body']
        assert len(f['attachments']) == n_files + 1, 'file missing'
        print('note posted with mention and file')

        # An activity: plan, edit, mark done with feedback.
        await ch.get_by_role('button', name='Activity', exact=True).click(); await pg.wait_for_timeout(600)
        form = ch.locator('form'); await form.get_by_label('Summary').fill(f'QA follow-up {RUN}')
        await form.get_by_role('button', name='Schedule').click(); await pg.wait_for_timeout(1500)
        card = ch.locator('ul li', has_text=f'QA follow-up {RUN}').filter(has=pg.get_by_role('button', name='Edit'))
        assert await card.count() == 1, 'activity not planned'
        await card.get_by_role('button', name='Edit').click(); await pg.wait_for_timeout(500)
        await ch.locator('form').get_by_label('Summary').fill(f'QA follow-up {RUN} (edited)')
        await ch.locator('form').get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1500)
        card = ch.locator('ul li', has_text=f'QA follow-up {RUN} (edited)').filter(has=pg.get_by_role('button', name='Edit'))
        assert await card.count() == 1, 'activity not edited'
        await card.get_by_role('button', name='Done', exact=True).click(); await pg.wait_for_timeout(300)
        card = ch.locator('ul li', has_text=f'QA follow-up {RUN} (edited)').filter(has=pg.locator('input'))
        await card.locator('input').fill(f'Client confirmed {RUN}')
        await card.get_by_role('button', name='Mark done').click(); await pg.wait_for_timeout(1500)
        assert await ch.get_by_text(f'Client confirmed {RUN}').count() >= 1, 'feedback not in the timeline'
        print('activity planned, edited and done')

        # Files from the header, then the documents list, then removing one.
        await ch.locator('input[type=file]').first.set_input_files({'name': 'qa-header.txt', 'mimeType': 'text/plain', 'buffer': b'qa'})
        await pg.wait_for_timeout(1800)
        await ch.locator('header button', has=pg.locator('svg.lucide-paperclip')).first.click(); await pg.wait_for_timeout(500)
        row = ch.locator('li', has_text='qa-header.txt').first
        assert await row.count() == 1, 'header file missing from documents'
        await row.hover(); await row.get_by_role('button', name='Remove').click(); await confirm()
        f = (await feed())['body']
        assert not [a for a in f['attachments'] if a['name'] == 'qa-header.txt'], 'file not removed'
        print('header attach and remove ok')

        # Timeline filters.
        counts = {}
        for name in ['All', 'Notes', 'Changes', 'Files']:
            await ch.get_by_role('button', name=name, exact=True).click(); await pg.wait_for_timeout(300)
            counts[name] = await ch.locator('ol > li').count()
        print('filters', counts)
        assert counts['All'] >= counts['Notes'] >= 1 and counts['Files'] >= 1

        # Remove the QA note.
        await ch.get_by_role('button', name='All', exact=True).click(); await pg.wait_for_timeout(300)
        notes = await ch.get_by_text('QA check of the notes').count()
        note = ch.locator('ol > li', has_text='QA check of the notes').first
        await note.hover(); await note.get_by_role('button', name='Delete note').click(); await confirm()
        assert await ch.get_by_text('QA check of the notes').count() == notes - 1, 'note not removed'
        print('note removed')
        await ch.screenshot(path=OUT + 'chatter_flow.png')
        assert not errors, errors
        print('CHATTER FLOW OK')
        await br.close()

asyncio.run(main())
