"""Email allowlist, account sync, share and revoke, no implicit Ads Admin access."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1280,'height':800})
    page.set_default_timeout(10000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(os.environ.get('UA_TEST_URL','http://127.0.0.1:4179'))
    def click(name):page.get_by_role('button',name=name,exact=True).click()
    def login(name):page.get_by_role('button',name=name).click()
    def admin_nav():
        if not page.get_by_role('button',name='My Ads accounts',exact=True).is_visible():click('ADMINISTRATION')
    def assert_accounts(expected):
        actual=page.get_by_label('Google Ads account',exact=True).locator('option').all_inner_texts()
        assert actual==expected,actual
    page.get_by_label('Work email').fill('other@example.com')
    click('Sign in with email (demo)')
    assert page.get_by_role('alert').inner_text().startswith('Email is not')
    page.get_by_label('Work email').fill('LINH@DEMO.LOCAL')
    click('Sign in with email (demo)')
    assert_accounts(['UA Account 01'])
    click('Sync Accounts')
    admin_nav()
    page.locator('.sidebar').get_by_role('button',name='My Ads accounts',exact=True).click()
    assert page.get_by_role('cell',name='000-000-0001',exact=True).is_visible()
    assert page.get_by_role('cell',name='000-000-0002',exact=True).count()==0
    page.reload()
    assert_accounts(['UA Account 01'])
    click('Sign out')
    login('Admin admin@demo.local Admin')
    assert_accounts(['UA Account 01','UA Account 02'])
    admin_nav();click('Google Ads Accounts')
    def shared(account,emails):
        row=page.get_by_role('row').filter(has_text=account)
        row.get_by_role('button',name='Edit',exact=True).click()
        page.get_by_label('Shared emails').fill(emails)
        click('Save')
    shared('UA Account 02','admin@demo.local, minh@demo.local, linh@demo.local')
    click('Sign out');login('Linh · UA linh@demo.local UA')
    assert_accounts(['UA Account 01','UA Account 02'])
    admin_nav();page.locator('.sidebar').get_by_role('button',name='My Ads accounts',exact=True).click()
    page.screenshot(path='/tmp/ua-sync.png')
    click('Activity History')
    assert page.get_by_text('Sync Ads accounts (mock)',exact=True).count()>=1
    click('Sign out');login('Admin admin@demo.local Admin')
    admin_nav();click('Google Ads Accounts')
    shared('UA Account 01','minh@demo.local')
    shared('UA Account 02','minh@demo.local')
    click('Create campaigns')
    assert page.get_by_text('No Google Ads accounts shared with',exact=False).is_visible()
    assert page.get_by_role('button',name='Continue to campaigns').count()==0
    click('Sign out');login('Linh · UA linh@demo.local UA')
    assert page.get_by_text('No Google Ads accounts shared with',exact=False).is_visible()
    click('Sync Accounts')
    page.locator('.sidebar').get_by_role('button',name='My Ads accounts',exact=True).click()
    assert page.get_by_text('No accounts shared with this email.',exact=True).is_visible()
    assert not errors,errors
    print('PASS: unknown email denied, case-insensitive email sign-in, automatic sync, refresh, share/revoke, reload, audit and no implicit admin access')
    b.close()
