"""Run against local Wrangler+D1 seeded by tests/seed-local.ts ONLY."""
import os,uuid,json as jsonlib,http.client,urllib.parse
from playwright.sync_api import sync_playwright
origin=os.getenv('UA_WORKER_URL','http://127.0.0.1:8790')
class Response:
 def __init__(self,r):self.status_code=r.status;self.text=r.read().decode()
 def json(self):return jsonlib.loads(self.text)
class Client:
 def __init__(self,token=''):self.token=token
 def request(self,method,url,body=None,headers=None):
  u=urllib.parse.urlsplit(url);conn=http.client.HTTPConnection(u.hostname,u.port,timeout=10);h=dict(headers or {});h['Cookie']='ua_session='+self.token
  if body is not None:h['Content-Type']='application/json'
  conn.request(method,u.path,body=jsonlib.dumps(body) if body is not None else None,headers=h);r=Response(conn.getresponse());conn.close();return r
 def get(self,url,**kw):return self.request('GET',url)
 def post(self,url,json=None,headers=None):return self.request('POST',url,json,headers)
def client(i):return Client(str(i)*64)
def get(s): 
 r=s.get(origin+'/api/workspace');assert r.status_code==200,r.text;return r.json()
def post(s,rev,changes,expected=200,headers=None):
 r=s.post(origin+'/api/workspace',json={'revision':rev,'changes':changes},headers=headers or {'Origin':origin});assert r.status_code==expected,(r.status_code,r.text[:500]);return r.json()
assert Client().get(origin+'/api/workspace').status_code==401
assert Client().get(origin+'/api/auth/start',allow_redirects=False).status_code==503
a,u,l=client(1),client(2),client(3)
assert Client().get(origin+'/api/ads/status').status_code==401
assert a.get(origin+'/api/ads/status').json()=={'configured':False,'connected':False}
assert l.post(origin+'/api/ads/accounts',json={},headers={'Origin':origin}).status_code==503
assert l.post(origin+'/api/ads/conversions',json={'customerId':'1234567890'},headers={'Origin':origin}).status_code==503
assert l.post(origin+'/api/ads/conversions',json={'customerId':'../mutate'},headers={'Origin':origin}).status_code==400
assert l.post(origin+'/api/ads/disconnect',json={},headers={'Origin':'https://evil.example'}).status_code==403
assert l.post(origin+'/api/ads/mutate',json={},headers={'Origin':origin}).status_code==404
admin=get(a); lin=get(l)
assert len(lin['state']['accounts'])==1 and len(lin['state']['users'])==1
assert all(c['account']=='account1' for c in lin['state']['conversions'])
ua=lin['state']['users'][0]
post(l,lin['revision'],[{'kind':'users','id':ua['id'],'value':dict(ua,role='Admin')}],403)
post(l,lin['revision'],[{'kind':'languages','id':'CSRF','value':'CSRF'}],403,{'Origin':'https://evil.example'})
# Separate sessions: add preset -> second sees it; stale revision blocked.
name='Shared '+uuid.uuid4().hex[:6]
post(a,admin['revision'],[{'kind':'languages','id':name,'value':name}])
assert name in get(u)['state']['languages']
post(l,lin['revision'],[{'kind':'languages','id':'STALE','value':'STALE'}],409)
assert 'STALE' not in get(a)['state']['languages']
assert any(x['user']=='admin@demo.local' and x['target']==name for x in get(a)['state']['audit'])
assert all(x['user']=='linh@demo.local' for x in get(l)['state']['audit'])
# Verify Google OAuth screen and actual shared browser mutation via UI, no mock login.
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 c1=b.new_context(viewport={'width':1280,'height':800});c2=b.new_context(viewport={'width':1280,'height':800})
 page=c1.new_page();page.set_default_timeout(10000);page.goto(origin);page.get_by_role('link',name='Sign in with Google').wait_for()
 assert page.get_by_role('button',name='Admin admin@demo.local Admin').count()==0
 c1.add_cookies([{'name':'ua_session','value':'1'*64,'url':origin}]);c2.add_cookies([{'name':'ua_session','value':'2'*64,'url':origin}])
 page.reload();page.get_by_role('heading',name='Google Ads connection').wait_for();page.locator('.sidebar').get_by_role('button',name='Create campaigns').click();page.get_by_label('Google Ads account',exact=True).wait_for()
 page.get_by_role('button',name='RESOURCES',exact=True).click()
 page.get_by_role('button',name='Language Presets',exact=True).click()
 page.get_by_role('button',name='Add preset',exact=True).click()
 label='UI shared '+uuid.uuid4().hex[:6]
 page.get_by_label('Language / preset name').fill(label)
 page.get_by_role('button',name='Save',exact=True).click()
 page.get_by_text('Synced to D1',exact=True).first.wait_for()
 page2=c2.new_page();page2.goto(origin)
 page2.get_by_role('button',name='RESOURCES',exact=True).click()
 page2.get_by_role('button',name='Language Presets',exact=True).click()
 page2.get_by_text(label,exact=True).wait_for()
 page2.reload();page2.get_by_role('button',name='RESOURCES',exact=True).click();page2.get_by_role('button',name='Language Presets',exact=True).click();page2.get_by_text(label,exact=True).wait_for()
 # Build and simulate the seed campaigns through the real D1-backed UI.
 page.locator('.sidebar').get_by_role('button',name='Create campaigns').click()
 page.get_by_role('button',name='Continue to campaigns',exact=True).click()
 page.get_by_role('button',name='Continue to ad groups',exact=True).click()
 page.get_by_role('button',name='Review campaigns',exact=True).click()
 page.get_by_role('button',name='Create campaigns',exact=True).last.click()
 page.get_by_role('button',name='Confirm simulation',exact=True).click()
 page.get_by_text('Synced to D1',exact=True).first.wait_for()
 shared=get(u)
 assert len(shared['state']['campaigns'])>=2 and len(shared['state']['draft'])==0,shared['state']['campaigns']
 assert any(x['action']=='Create campaigns' and x['user']=='admin@demo.local' for x in get(a)['state']['audit'])
 b.close()
# Revoke whitelist: live session invalid immediately.
admin=get(a);target=next(x for x in admin['state']['users'] if x['id']=='ua2')
post(a,admin['revision'],[{'kind':'users','id':target['id'],'value':dict(target,active=False)}])
assert l.get(origin+'/api/workspace').status_code in (401,403)
assert a.post(origin+'/api/auth/logout',json={},headers={'Origin':origin}).status_code==200
assert a.get(origin+'/api/workspace').status_code==401
print('PASS: real local Worker/D1, auth required, fail closed OAuth config, scopes, CSRF, CAS conflict, shared data across sessions/browsers, server audit, revocation/logout')
