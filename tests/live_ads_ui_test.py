"""Synthetic browser responses only; never hits real Google Ads."""
import os
from playwright.sync_api import sync_playwright
origin=os.getenv('UA_WORKER_URL','http://127.0.0.1:8796')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 c=b.new_context(viewport={'width':1440,'height':900})
 c.add_cookies([{'name':'ua_session','value':'2'*64,'url':origin}])
 page=c.new_page()
 calls=[]
 def route(r):
  path=r.request.url.split('/api/ads/')[1]
  calls.append(path)
  if path=='status':r.fulfill(json={'configured':True,'connected':True})
  elif path=='accounts':r.fulfill(json={'accounts':[{'id':'1234567890','name':'APP76 IPTV','manager':False,'currency':'USD','timeZone':'Asia/Bangkok','status':'ENABLED','via':''},{'id':'9876543210','name':'APP83 Drama','manager':False,'currency':'USD','timeZone':'Asia/Bangkok','status':'ENABLED','via':'5555555555'}],'warnings':[]})
  elif path=='conversions':
   customer=r.request.post_data_json['customerId']
   names=('Install IPTV','Ad impression IPTV') if customer=='1234567890' else ('Install Drama','Ad impression Drama')
   app='com.example.iptv' if customer=='1234567890' else 'com.example.drama'
   conversions=[{'id':str(i),'name':name,'status':'ENABLED','type':'GOOGLE_PLAY_DOWNLOAD' if i==1 else 'FIREBASE_ANDROID_CUSTOM','category':'DOWNLOAD' if i==1 else 'DEFAULT','appId':app,'event':'' if i==1 else 'ad_impression','primary':True,'counting':'ONE_PER_CLICK','defaultValue':0,'alwaysDefault':False,'owner':'customers/'+customer} for i,name in enumerate(names,1)]
   r.fulfill(json={'accountId':customer,'conversions':conversions,'warnings':[]})
  else:r.abort()
 page.route('**/api/ads/**',route)
 page.goto(origin)
 page.get_by_role('button',name='APP76 IPTV',exact=True).wait_for()
 page.get_by_text('Install IPTV',exact=True).wait_for()
 page.get_by_label('Filter app ID').select_option('com.example.iptv')
 page.get_by_text('CPI · Install candidate').wait_for()
 page.get_by_text('ROAS · IAA candidate').wait_for()
 page.get_by_role('button',name='APP83 Drama',exact=True).click()
 page.get_by_text('Install Drama',exact=True).wait_for()
 assert page.get_by_text('Install IPTV',exact=True).count()==0
 page.get_by_role('button',name='dark mode').click()
 page.screenshot(path='/tmp/ua15-ui.png',full_page=True)
 assert all(x in calls for x in ['status','accounts','conversions'])
 b.close()
print('PASS: auto sync, account switch, conversion filtering and IAA suggestions, dark mode (synthetic Google Ads responses)')
