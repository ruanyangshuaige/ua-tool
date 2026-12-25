"""IAA strategy and auto-selection regression, 1280px laptop viewport."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':800})
    page.set_default_timeout(9000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(os.environ.get('UA_TEST_URL','http://127.0.0.1:4173'))
    page.get_by_role('button',name='Admin admin@demo.local Admin').click()
    def click(name):page.get_by_role('button',name=name,exact=True).click()
    def config():return page.locator('.bidding-config').first
    def install():return config().get_by_label('Install conversion (Google Play)',exact=True).input_value()
    assert install()=='conv-install'
    assert 'Install volume' in config().inner_text() and 'All users' in config().inner_text()
    assert config().locator('.action-list').count()==0
    click('Clear draft')
    page.get_by_role('button',name='Target ROAS',exact=False).click()
    assert install()=='conv-install'
    assert config().get_by_role('checkbox',name='APP76_IPTV_ad_impression').is_checked()
    page.get_by_label('Application',exact=True).select_option('app71')
    assert install()=='conv-71-install'
    assert config().get_by_role('checkbox',name='APP71_SantaCall_ad_impression').is_checked()
    page.get_by_label('Application',exact=True).select_option('app76')
    page.get_by_label('Google Ads account',exact=True).select_option('account2')
    assert install()=='conv-a2-install'
    assert 'ROAS requires at least one' in config().inner_text()
    # Missing event blocks review without inventing a conversion
    click('Continue to campaigns')
    click('Continue to ad groups')
    click('Review campaigns')
    assert 'Fix validation issues' in page.locator('body').inner_text()
    assert page.get_by_role('button',name='Create campaigns',exact=True).last.is_disabled()
    click('Edit')
    page.locator('.bidding-config [title="Create in-app conversion"]').click()
    assert page.get_by_label('Source',exact=True).input_value()=='Firebase / GA4'
    assert page.get_by_label('Event',exact=True).input_value()=='ad_impression'
    assert page.get_by_label('Conversion value',exact=True).input_value()=='Dynamic'
    click('Save simulated conversion')
    assert page.get_by_role('checkbox',name='APP76_IPTV_ad_impression').is_checked()
    # target disabled uses deterministic NoTarget name and local validation accepts it
    page.get_by_label('Set a target return on ad spend (optional)',exact=True).uncheck()
    assert 'Roas_NoTarget_' in page.locator('.editor-title').inner_text()
    click('Continue to ad groups'); click('Review campaigns')
    assert 'Local validation passed' in page.locator('body').inner_text()
    click('Create campaigns');click('Confirm simulation')
    # new matrix on same app/account auto picks newly created event
    page.get_by_role('button',name='Create campaigns',exact=True).first.click()
    click('Quick matrix')
    assert install()=='conv-a2-install'
    assert config().get_by_role('checkbox',name='APP76_IPTV_ad_impression').is_checked()
    page.get_by_label('ROAS targets (%)',exact=True).fill('73, 80')
    click('Add to draft')
    assert page.locator('.campaign-table tbody > tr').count()==4
    page.get_by_label('Select all campaigns').check()
    click('Auto conversions')
    click('Continue to ad groups');click('Review campaigns')
    assert 'Local validation passed' in page.locator('body').inner_text()
    assert 'Install: APP76_IPTV_install_A2' in page.locator('body').inner_text()
    assert 'Optimize: APP76_IPTV_ad_impression' in page.locator('body').inner_text()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert not errors,errors
    browser.close()
    print('PASS: CPI/ROAS, separate conversion roles, account/app switch, missing action blocks create, prefilled conversion creation, no target, matrix and bulk auto conversions.')
