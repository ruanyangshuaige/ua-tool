// Local Worker/D1 + simulated Google Ads only. Never connect to production.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {execFileSync,spawn} from 'node:child_process'
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {build} from 'esbuild'
import {seal} from '../worker/ads.ts'
import {initialState} from '../src/model.ts'
const id='1234567890',other='9876543210',key='a'.repeat(64),users=initialState().users,writes=[],queries=[]
let outcome='ok',budget=50,status='ENABLED'
const code=(await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{modules:true,script:code,compatibilityDate:'2026-12-24',d1Databases:['DB'],bindings:{GOOGLE_ADS_ENABLED:'true',GOOGLE_ADS_WRITE_ENABLED:'true',GOOGLE_ADS_MANAGE_ENABLED:'true',GOOGLE_ADS_MANAGE_EMAILS:users[0].email,GOOGLE_ADS_WRITE_EMAILS:users.map(u=>u.email).join(','),ADS_TOKEN_KEY:key,GOOGLE_CLIENT_ID:'fake',GOOGLE_CLIENT_SECRET:'fake'},serviceBindings:{ASSETS:async req=>{const path=new URL(req.url).pathname;try{return new Response(await readFile(path.startsWith('/assets/')?'dist'+path:'dist/index.html'),{headers:{'Content-Type':path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html'}})}catch{return new Response('not found',{status:404})}}},outboundService:async req=>{
 const url=new URL(req.url),path=url.pathname,token=req.headers.get('authorization'),cid=token==='Bearer token1'?id:token==='Bearer token2'?other:''
 assert.equal(url.hostname,'googleads.googleapis.com');assert(cid)
 if(path.endsWith('listAccessibleCustomers'))return Response.json({resourceNames:['customers/'+cid]})
 assert.equal(path.startsWith('/v26/customers/'+cid+'/'),true)
 const body=await req.json()
 if(path.endsWith('googleAds:mutate')){
  assert.equal(body.partialFailure,false);assert.equal(typeof body.validateOnly,'boolean')
  for(const op of body.mutateOperations){const kind=Object.keys(op)[0];assert(['campaignOperation','campaignBudgetOperation'].includes(kind));assert.deepEqual(Object.keys(op[kind]).sort(),['update','updateMask']);assert(op[kind].update.resourceName.startsWith('customers/'+cid+'/'))}
  if(!body.validateOnly){writes.push(body);if(outcome==='unknown')return Response.json({error:{message:'Unavailable'}},{status:503});if(outcome==='reject')return Response.json({error:{message:'Invalid amount'}},{status:400});for(const o of body.mutateOperations){if(o.campaignBudgetOperation?.update.amountMicros)budget=Number(o.campaignBudgetOperation.update.amountMicros)/1e6;if(o.campaignOperation?.update.status)status=o.campaignOperation.update.status}}
  return Response.json(body.validateOnly?{}:{mutateOperationResponses:body.mutateOperations.map(op=>{const k=Object.keys(op)[0];return {[k.replace('Operation','Result')]:{resourceName:op[k].update.resourceName}}})})
 }
 const q=body.query;queries.push(q)
 if(q.includes('FROM customer LIMIT'))return Response.json({results:[{customer:{id:cid,descriptiveName:'Test APP76 IPTV',currencyCode:'USD',timeZone:'Asia/Bangkok',manager:false,status:'ENABLED'}}]})
 if(q.includes('FROM conversion_action'))return Response.json({results:[{conversionAction:{id:'1',name:'Play installs',appId:'com.demo.iptv',status:'ENABLED',type:'GOOGLE_PLAY_DOWNLOAD',primaryForGoal:true,ownerCustomer:'customers/'+cid,resourceName:'customers/'+cid+'/conversionActions/1'}}]})
 if(q.includes('FROM campaign_criterion'))return Response.json({results:[{campaign:{id:'333'},campaignCriterion:{type:'LOCATION',negative:false,location:{geoTargetConstant:'geoTargetConstants/2840'}}},{campaign:{id:'333'},campaignCriterion:{type:'LANGUAGE',language:{languageConstant:'languageConstants/1000'}}}]})
 if(q.includes('FROM geo_target_constant'))return Response.json({results:[{geoTargetConstant:{resourceName:'geoTargetConstants/2840',countryCode:'US',targetType:'Country',name:'United States'}}]})
 if(q.includes('FROM language_constant'))return Response.json({results:[{languageConstant:{resourceName:'languageConstants/1000',name:'English'}}]})
 if(q.includes('FROM ad_group'))return Response.json({results:[{adGroup:{id:'11',name:'Group 1',status:'PAUSED'}}]})
 if(q.includes('metrics.cost_micros'))return Response.json({results:[{campaign:{id:'333'},metrics:{costMicros:'20000000',conversionsValue:14}},{campaign:{id:'334'},metrics:{costMicros:'40000000',conversionsValue:28}}]})
 if(q.includes('metrics.biddable_app_install_conversions'))return Response.json({results:[{campaign:{id:'333'},metrics:{biddableAppInstallConversions:100}},{campaign:{id:'334'},metrics:{biddableAppInstallConversions:100}}]})
 if(q.includes('campaign_budget.amount_micros')){
  const setting={appId:'com.demo.iptv',appStore:'GOOGLE_APP_STORE'}
  const result=[{campaign:{id:'333',name:'APP76_IPTV_US_CPI_0.2',status,appCampaignSetting:{...setting,biddingStrategyGoalType:'OPTIMIZE_INSTALLS_TARGET_INSTALL_COST'},biddingStrategyType:'TARGET_CPA',targetCpa:{targetCpaMicros:'200000'},campaignBudget:'customers/'+cid+'/campaignBudgets/11'},campaignBudget:{amountMicros:String(budget*1e6),explicitlyShared:false,period:'DAILY'}},{campaign:{id:'334',name:'APP76_IPTV_WW_Roas_70',status:'PAUSED',appCampaignSetting:{...setting,biddingStrategyGoalType:'OPTIMIZE_RETURN_ON_ADVERTISING_SPEND'},biddingStrategyType:'TARGET_ROAS',targetRoas:{targetRoas:.7},campaignBudget:'customers/'+cid+'/campaignBudgets/12'},campaignBudget:{amountMicros:'40000000',explicitlyShared:true,period:'DAILY'}}]
  return Response.json({results:result})
 }
 if(q.includes('FROM campaign'))return Response.json({results:[{campaign:{appCampaignSetting:{appId:'com.demo.iptv',appStore:'GOOGLE_APP_STORE'}}}]})
 throw Error('Unexpected synthetic query '+q)
}}]}))
try{
 const db=await mf.getD1Database('DB')
 const sql=(await Promise.all(['0001_workspace.sql','0002_ads_read.sql','0003_live_builder.sql','0004_live_ui_preferences.sql','0005_ads_publish.sql','0006_ads_manage.sql'].map(x=>readFile('migrations/'+x,'utf8')))).join('\n')
 for(const stmt of sql.split('\n').filter(x=>x.trim()&&!x.trim().startsWith('--')).join('\n').split(';').filter(x=>x.trim()))await db.prepare(stmt).run()
 for(const line of execFileSync(process.execPath,['--experimental-strip-types','tests/seed-local.ts'],{encoding:'utf8'}).trim().split('\n'))await db.prepare(line).run()
 for(let i=0;i<2;i++){const u=users[i],subject='test-google-sub-'+u.id;await db.prepare('INSERT INTO ads_credentials VALUES (?,?,?,?)').bind(u.id,u.email,subject,await seal(key,{user_id:u.id,email:u.email,subject},{access:'token'+(i+1),expires:Date.now()+3600000})).run()}
 const call=async(who,path,body)=>{const r=await mf.dispatchFetch('http://localhost/api/live/manage/'+path,{method:body?'POST':'GET',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:'ua_session='+String(who).repeat(64)},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}}
 assert.equal((await call(0,'campaigns?customerId='+id)).status,401)
 assert.equal((await call(2,'campaigns?customerId='+id)).status,403)
 const read=await call(1,'campaigns?customerId='+id+'&period=LAST_7_DAYS')
 assert.equal(read.status,200,JSON.stringify(read));assert.equal(read.body.campaigns[0].cost,20);assert.equal(read.body.campaigns[0].installs,100);assert.deepEqual(read.body.campaigns[0].geo,['US']);assert.equal(read.body.campaigns[1].strategy,'ROAS');assert.equal(read.body.writeEnabled,true)
 assert.equal((await call(1,'groups?customerId='+id+'&campaignId=333')).body.groups[0].name,'Group 1')
 const payload={customerId:id,ids:['333'],change:{budget:{mode:'increasePercent',value:20},status:'PAUSED'}}
 assert.equal((await call(1,'apply',{...payload,validationId:crypto.randomUUID(),confirm:'APPLY_REAL_EDITS'})).status,404)
 assert.equal((await call(1,'validate',{...payload,ids:['334']})).status,400)
 const v=await call(1,'validate',payload);assert.equal(v.status,200,JSON.stringify(v));assert.equal(v.body.job.status,'VALIDATED');assert.equal(v.body.job.rows[0].after.budget,60);assert.equal(writes.length,0)
 assert.equal((await call(2,'apply',{...payload,validationId:v.body.job.id,confirm:'APPLY_REAL_EDITS'})).status,403)
 const apply={...payload,validationId:v.body.job.id,confirm:'APPLY_REAL_EDITS'}
 budget=55;assert.equal((await call(1,'apply',apply)).status,409);assert.equal(writes.length,0);budget=50
 const responses=await Promise.all([call(1,'apply',apply),call(1,'apply',apply)]);assert(responses.some(r=>r.body.job?.status==='APPLIED'),JSON.stringify(responses));assert.equal(writes.length,1);assert.equal(budget,60);assert.equal(status,'PAUSED')
 assert.equal((await call(1,'apply',apply)).body.job.status,'APPLIED');assert.equal(writes.length,1)
 // Browser smoke before the uncertain lock, if local Playwright/Chromium are installed.
 if(process.env.UA_BROWSER_TEST==='1'){const url=await mf.ready;await new Promise((resolve,reject)=>{const child=spawn('python',['tests/manage-ui-test.py',url.origin],{stdio:'inherit'});child.on('exit',code=>code===0?resolve():reject(Error('Browser test failed '+code)))})}
 const second={customerId:id,ids:['333'],change:{budget:{mode:'set',value:80}}}
 const v2=await call(1,'validate',second);assert.equal(v2.status,200,JSON.stringify(v2));outcome='reject';assert.equal((await call(1,'apply',{...second,validationId:v2.body.job.id,confirm:'APPLY_REAL_EDITS'})).body.job.status,'REJECTED')
 outcome='ok';const v3=await call(1,'validate',second);assert.equal(v3.status,200);outcome='unknown';assert.equal((await call(1,'apply',{...second,validationId:v3.body.job.id,confirm:'APPLY_REAL_EDITS'})).body.job.status,'UNKNOWN');outcome='ok';assert.equal((await call(1,'validate',second)).status,409)
 assert.equal((await call(1,'history?customerId='+id)).body.jobs[0].status,'UNKNOWN')
 const denied=await call(2,'validate',{...second,customerId:other,change:{status:'ENABLED'}});assert.equal(denied.status,200,JSON.stringify(denied));assert.equal(denied.body.writeEnabled,false)
 const audit=await db.prepare("SELECT * FROM audit_events WHERE action='Google Ads edit: APPLIED'").all();assert.equal(audit.results[0].actor,users[0].email)
 console.log('PASS: local management Worker/D1 read/report, scoped access, before/after, validate-only, write gate, stale config, concurrent claim, receipt, rejection, unknown lock, audit; Google Ads simulated')
}finally{await mf.dispose()}
