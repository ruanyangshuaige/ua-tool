// Local only: actual workerd+D1 with all outbound requests intercepted.
// Never uses OAuth credentials, production D1, or Google Ads endpoints over the network.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {execFileSync,spawn} from 'node:child_process'
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {build} from 'esbuild'
import {seal} from '../worker/ads.ts'
import {initialState,newCampaign,autoBidding} from '../src/model.ts'
const id='1234567890',other='9876543210',key='a'.repeat(64),calls=[]
const identities=initialState().users
const code=(await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{modules:true,script:code,compatibilityDate:'2026-12-24',d1Databases:['DB'],bindings:{GOOGLE_ADS_ENABLED:'true',ADS_TOKEN_KEY:key,SPY_META_TOKEN:'test-meta',SPY_TIKTOK_KEY:'test-key',SPY_TIKTOK_SECRET:'test-secret',GOOGLE_CLIENT_ID:'fake',GOOGLE_CLIENT_SECRET:'fake'},serviceBindings:{ASSETS:async req=>{const path=new URL(req.url).pathname;try{const f=path.startsWith('/assets/')?'dist'+path:'dist/index.html';return new Response(await readFile(f),{headers:{'Content-Type':f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html'}})}catch{return new Response('not found',{status:404})}}},outboundService:async req=>{
 const url=new URL(req.url),token=req.headers.get('authorization'),path=url.pathname
 if(url.hostname==='storage.googleapis.com'){
  assert.equal(token,null)
  assert(req.headers.get('range')?.startsWith('bytes='))
  const fixture={advertiser_disclosed_name:'Fixture',ad_format_type:'VIDEO',creative_page_url:'https://adstransparency.google.com/advertiser/AR1/creative/CR1',region_stats:[{region_code:'DE',first_shown:'2025-01-01',last_shown:'2025-01-03'}]}
  return new Response('partial\n'+JSON.stringify(fixture)+'\npartial',{status:206})
 }
 if(url.hostname==='graph.facebook.com'){
  assert.equal(token,'Bearer test-meta')
  return Response.json({data:[{id:'123456789123456789',page_name:'Test',ad_delivery_start_time:'2025-01-01',ad_creative_bodies:['sample']}]})
 }
 if(url.hostname==='open.tiktokapis.com'){
  if(path==='/v2/oauth/token/')return Response.json({access_token:'local-tiktok'})
  assert.equal(token,'Bearer local-tiktok')
  return new Response('{"data":{"ads":[{"advertiser":{"business_name":"Test"},"ad":{"id":9876543210123456789,"first_shown_date":20250101,"last_shown_date":20250103,"videos":[{}]}}]},"error":{"code":"ok"}}',{headers:{'Content-Type':'application/json'}})
 }
 calls.push({token,path})
 assert.equal(url.hostname,'googleads.googleapis.com')
 const customer=token==='Bearer test-1'?id:token==='Bearer test-2'?other:''
 assert(customer)
 if(path.endsWith('listAccessibleCustomers'))return Response.json({resourceNames:['customers/'+customer]})
 assert.equal(path,'/v26/customers/'+customer+'/googleAds:search')
 const body=await req.json(),q=body.query
 if(q.includes('FROM customer LIMIT'))return Response.json({results:[{customer:{id:customer,descriptiveName:'Account '+customer,currencyCode:'USD',manager:false,timeZone:'Asia/Bangkok',status:'ENABLED'}}]})
 if(q.includes('FROM conversion_action'))return Response.json({results:[{conversionAction:{id:'1',name:'Google Play installs',appId:'com.demo.iptv',status:'ENABLED',type:'GOOGLE_PLAY_DOWNLOAD',primaryForGoal:true,ownerCustomer:'customers/'+customer,resourceName:'customers/'+customer+'/conversionActions/1'}},{conversionAction:{id:'2',name:'Firebase ad revenue',appId:'com.demo.iptv',status:'ENABLED',type:'FIREBASE_ANDROID_CUSTOM',primaryForGoal:true,firebaseSettings:{eventName:'ad_impression'},valueSettings:{alwaysUseDefaultValue:false,defaultValue:0},ownerCustomer:'customers/'+customer,resourceName:'customers/'+customer+'/conversionActions/2'}}]})
 if(q.includes('FROM campaign WHERE'))return Response.json({results:[{campaign:{appCampaignSetting:{appId:'com.demo.iptv',appStore:'GOOGLE_APP_STORE'}}}]})
 throw Error('Unexpected query '+q)
}}]}))
try{
 const db=await mf.getD1Database('DB')
 const sql=(await Promise.all(['0001_workspace.sql','0002_ads_read.sql','0003_live_builder.sql','0004_live_ui_preferences.sql','0005_ads_publish.sql','0008_spy.sql','0009_spy_sources.sql'].map(x=>readFile('migrations/'+x,'utf8')))).join('\n')
 for(const line of sql.split('\n').filter(x=>x.trim()&&!x.trim().startsWith('--')).join('\n').split(';').filter(x=>x.trim()))await db.prepare(line).run()
 const seed=execFileSync(process.execPath,['--experimental-strip-types','tests/seed-local.ts'],{encoding:'utf8'}).trim()
 for(const line of seed.split('\n'))await db.prepare(line).run()
 for(let i=0;i<2;i++){const u=identities[i],subject='test-google-sub-'+u.id;await db.prepare('INSERT INTO ads_credentials VALUES (?,?,?,?)').bind(u.id,u.email,subject,await seal(key,{user_id:u.id,email:u.email,subject},{access:'test-'+(i+1),expires:Date.now()+3600000})).run()}
 const call=async(who,customerId,changes,revision)=>{const r=await mf.dispatchFetch('http://localhost/api/live/builder',{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:'ua_session='+String(who).repeat(64)},body:JSON.stringify({customerId,changes,revision})});return {status:r.status,body:await r.json()}}
 assert.equal((await call(0,id)).status,401)
 const spy=(who,data)=>mf.dispatchFetch('http://localhost/api/spy',{method:data?'POST':'GET',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:'ua_session='+String(who).repeat(64)},body:JSON.stringify(data)})
 assert.equal((await spy(9)).status,401)
 const sample={platform:'Meta',advertiser:'Fixture',url:'https://example.invalid/1',geo:'DE',lang:'de',vertical:'IPTV',format:'Video',first:'2025-01-01',last:'2025-01-02'}
 assert.equal((await spy(1,{op:'watch',data:'Fixture'})).status,200)
 assert.equal((await spy(1,{op:'import',data:[sample,sample]})).status,200)
 assert.equal((await spy(1,{op:'save',data:{...sample,app:'T1'}})).status,200)
 const library=await (await spy(2)).json()
 assert.equal(library.items.length,1);assert.equal(library.items[0].app,'T1')
 assert.deepEqual(library.watches,['fixture'])
 console.log('PASS: Spy authentication, tracking, duplicate suppression, shared library')
 const runSource=(who,platform,action='once',geo='DE')=>spy(who,{op:'source',data:{platform,term:'Fixture',geo,action}})
 assert.equal((await runSource(2,'Google')).status,403)
 assert.equal((await runSource(1,'Meta','once','JP')).status,400)
 for(const p of ['Google','TikTok','Meta']){
  const response=await runSource(1,p,'auto')
  const message=await response.text()
  assert(message.includes('1 thêm/cập nhật'),message)
 }
 const result=await (await spy(1)).json()
 assert.equal(result.feeds.filter(x=>x.enabled).length,3)
 assert(result.items.some(x=>x.url.endsWith('9876543210123456789')))
 assert(!JSON.stringify(result).includes('test-meta'))
 const google=result.items.find(x=>x.platform==='Google')
 assert.equal((await spy(1,{op:'save',data:{...google,app:'T2'}})).status,200)
 assert.equal((await runSource(1,'Google')).status,200)
 const again=await (await spy(1)).json()
 assert.equal(again.items.length,4)
 assert.equal(again.items.find(x=>x.platform==='Google').app,'T2')
 for(const p of ['Google','TikTok','Meta'])assert.equal((await runSource(1,p,'stop')).status,200)
 console.log('PASS: Spy connectors, roles, schedule controls, 64-bit IDs and upsert (synthetic upstream)')
 const a=await call(1,id);assert.equal(a.status,200,JSON.stringify(a));assert.equal(a.body.state.accounts[0].id,'ads:'+id)
 assert.equal((await call(2,id)).status,403)
 const b=await call(2,other);assert.equal(b.status,200,JSON.stringify(b));assert.equal(b.body.state.accounts[0].id,'ads:'+other)
 const preference=async(who,body)=>{const r=await mf.dispatchFetch('http://localhost/api/live/preferences',{method:body?'POST':'GET',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:'ua_session='+String(who).repeat(64)},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}}
 const pref={customerId:id,appId:a.body.state.apps[0].id,strategy:'Roas',targetEnabled:true,cpiBid:'0.2',roasBid:'73',quick:{market:'us',creative:'creative1',budget:'5',groups:'2',language:'English'}}
 assert.equal((await preference(0)).status,401)
 assert.equal((await preference(1,pref)).status,200)
 assert.deepEqual((await preference(1)).body.preferences,[pref])
 assert.deepEqual((await preference(2)).body.preferences,[])
 assert.equal((await preference(2,pref)).status,403)
 assert.equal((await preference(1,{...pref,appId:'adsapp:com.other.app'})).status,403)
 assert.equal((await preference(1,{...pref,cpiBid:'-1'})).status,400)
 const s=a.body.state,account=s.accounts[0].id,app=s.apps[0].id,row=newCampaign({account,app,type:'Roas',bid:'70',...autoBidding(s.conversions,account,app,'Roas')})
 const saved=await call(1,id,[{kind:'draft',id:row.id,value:row}],a.body.revision);assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.body.state.draft.length,1)
 assert.equal((await call(1,id,[{kind:'draft',id:row.id,value:row}],a.body.revision)).status,409)
 assert.equal((await call(1,id,[{kind:'draft',id:row.id,value:{...row,account:'ads:'+other}}],saved.body.revision)).status,403)
 const reopened=await call(1,id);assert.equal(reopened.body.state.draft.length,1)
 const second=await call(2,other);assert.equal(second.body.state.draft.length,0)
 const confirmed=await call(1,id,[{kind:'draft',id:row.id,value:null},{kind:'campaigns',id:row.id,value:row}],reopened.body.revision)
 assert.equal(confirmed.status,200,JSON.stringify(confirmed));assert.equal(confirmed.body.state.campaigns.length,1)
 if(process.env.UA_BROWSER_TEST==='1'){
  const url=String(await mf.ready)
  await new Promise((resolve,reject)=>{const child=spawn('python',['tests/live-builder-ui.py'],{stdio:'inherit',env:{...process.env,UA_TEST_URL:url}});child.on('exit',c=>c===0?resolve():reject(Error('Browser test failed '+c)));child.on('error',reject)})
 }
 const rows=await db.prepare('SELECT user_id,email,customer_id,data FROM live_builder').all();assert.equal(rows.results.length,2)
 const demo=await db.prepare("SELECT data FROM workspace_items WHERE kind='campaigns'").all();assert(!demo.results.some(x=>x.data.includes('ads:'+id)))
 await db.prepare('DELETE FROM ads_credentials WHERE user_id=?').bind(identities[0].id).run();assert.equal((await call(1,id)).status,409)
 assert(calls.every(c=>!c.path.includes('mutate')))
 console.log('PASS: actual Worker/D1 migration, per-UA live catalog, private draft persistence, CAS, cross-user/account denial, simulation, disconnect; synthetic upstream only')
}finally{await mf.dispose()}
