"""Long text assets wrap visually but are never split or silently truncated."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1024,'height':768})
    page.set_default_timeout(10000)
    page.goto(os.environ.get('UA_TEST_URL','http://127.0.0.1:4179'))
    page.get_by_role('button',name='Admin admin@demo.local Admin').click()
    page.get_by_role('button',name='Continue to campaigns',exact=True).click()
    page.get_by_role('button',name='Continue to ad groups',exact=True).click()
    page.locator('.adgroup-card').first.get_by_role('button',name='New',exact=True).click()
    page.get_by_label('Creative set name').fill('Wrap regression')
    headline=page.get_by_label('Headlines',exact=True)
    description=page.get_by_label('Descriptions',exact=True)
    long_head='W'*93
    long_desc='This is a long description that can wrap without creating a new asset. '+('X'*120)
    headline.fill(long_head+'\nSecond headline')
    description.fill(long_desc)
    heads=page.locator('.asset-text-field').nth(0)
    descs=page.locator('.asset-text-field').nth(1)
    assert heads.locator('.asset-text-row').count()==2
    assert descs.locator('.asset-text-row').count()==1
    assert headline.input_value()==long_head+'\nSecond headline'
    assert description.input_value()==long_desc
    assert heads.locator('.asset-text-count').first.inner_text()=='93/30'
    assert descs.locator('.asset-text-count').first.inner_text()==f'{len(long_desc)}/90'
    assert headline.get_attribute('aria-invalid')=='true'
    assert description.get_attribute('aria-invalid')=='true'
    for field in [heads,descs]:
        assert field.locator('textarea').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
        assert field.locator('.asset-text-content').first.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1 && e.clientHeight>parseFloat(getComputedStyle(e).lineHeight)*1.5')
    assert page.get_by_role('button',name='Save creative',exact=True).is_disabled()
    assert page.get_by_text('Remove 63 characters',exact=True).is_visible()
    page.screenshot(path='/tmp/ua-text-wrap.png')
    # Paste six valid headlines: count limit remains enforced.
    headline.fill('One\nTwo\nThree\nFour\nFive\nSix')
    description.fill('A valid description')
    assert headline.get_attribute('aria-invalid')=='true'
    assert page.get_by_role('button',name='Save creative',exact=True).is_disabled()
    headline.fill('A'*30+'\nSecond headline')
    description.fill('B'*90)
    assert headline.get_attribute('aria-invalid')=='false'
    assert description.get_attribute('aria-invalid')=='false'
    page.get_by_role('button',name='Save creative',exact=True).click()
    assert page.locator('.adgroup-card').first.get_by_label('Creative set',exact=True).locator('option:checked').inner_text()=='Wrap regression'
    print('PASS: soft wrap, no horizontal overflow, logical asset count, 30/90 limits, overlength feedback, max assets and save')
    browser.close()
