# Optional browser smoke against the local synthetic Worker, never production.
import sys, shutil
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width': 1500,'height': 980})
    base=sys.argv[1]
    ctx.add_cookies([{'name':'ua_session','value':'1'*64,'url':base}])
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base,wait_until='domcontentloaded')
    page.get_by_role('button',name='Manage campaigns',exact=False).first.click(timeout=15000)
    expect(page.get_by_role('heading',name='Manage live campaigns')).to_be_visible(timeout=15000)
    expect(page.get_by_text('APP76_IPTV_US_CPI_0.2',exact=True)).to_be_visible(timeout=15000)
    page.get_by_label('Strategy',exact=True).select_option('ROAS')
    expect(page.get_by_text('APP76_IPTV_US_CPI_0.2',exact=True)).to_have_count(0)
    page.get_by_label('Strategy',exact=True).select_option('')
    page.get_by_text('APP76_IPTV_US_CPI_0.2',exact=True).click()
    expect(page.get_by_text('Group 1',exact=True)).to_be_visible(timeout=15000)
    page.get_by_label('Select APP76_IPTV_US_CPI_0.2').check()
    page.get_by_label('Budget change').fill('65')
    page.get_by_role('button',name='Review & validate',exact=True).click()
    expect(page.get_by_text('Validated changes · no edits applied')).to_be_visible(timeout=15000)
    expect(page.get_by_text('Budget: 60 → 65 USD',exact=True)).to_be_visible()
    page.get_by_label('I checked these changes and authorize updating the selected campaigns on Google Ads.').check()
    page.get_by_role('button',name='Apply real changes').click()
    expect(page.get_by_text('All changes applied. Campaign list is refreshing.')).to_be_visible(timeout=15000)
    page.get_by_role('button',name='Close',exact=True).last.click()
    expect(page.get_by_text('$65.00',exact=True).first).to_be_visible(timeout=15000)
    page.get_by_role('button',name='Edit history',exact=True).click()
    expect(page.get_by_role('heading',name='Real campaign edit history')).to_be_visible()
    assert not errors,errors
    print('PASS: Chromium live management filter, expand real group, bulk validation, confirm, edit receipt, refresh and history (synthetic upstream)')
    browser.close()
