"""Fresh-draft smoke test, laptop viewport and quick matrix."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1280,'height':800})
    page.set_default_timeout(9000)
    page.on('dialog', lambda d: d.accept())
    page.goto(os.environ.get('UA_TEST_URL','http://127.0.0.1:4173'))
    page.get_by_role('button',name='Admin admin@demo.local Admin').click()
    page.get_by_role('button',name='Clear draft',exact=True).click()
    page.get_by_role('button',name='Quick matrix',exact=True).click()
    page.get_by_label('CPI bids (comma separated)').fill('0.3, 0.4')
    page.get_by_role('button',name='Add to draft',exact=True).click()
    assert page.locator('.campaign-table tbody > tr').count()==4
    page.get_by_role('button',name='Continue to ad groups',exact=True).click()
    page.get_by_role('button',name='Add multiple',exact=True).click()
    page.get_by_label('Number of new ad groups (1–100)').fill('2')
    page.get_by_role('button',name='Save',exact=True).click()
    assert page.locator('.adgroup-card').count()==5
    page.get_by_role('button',name='Copy structure to all',exact=True).click()
    assert all('5 ad groups' in s for s in page.locator('.group-sidebar .pick-row').all_inner_texts())
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.get_by_role('button',name='Review campaigns',exact=True).click()
    assert 'Local validation passed' in page.locator('body').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    b.close()
    print('PASS: clean draft, quick matrix, add multiple ad groups, copy structure, review, 1280px no viewport overflow.')
