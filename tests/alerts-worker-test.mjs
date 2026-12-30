// Synthetic external API + local D1. No real Ads or Telegram requests.
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {build} from 'esbuild'
import {seal} from '../worker/ads.ts'
import {initialState} from '../src/model.ts'
import {ALERT_INTERVAL_MS,alertDefaults,reportDay} from '../src/alerts-model.ts'
const id='1234567890',key='a'.repeat(64),users=initialState().users,messages=[],queries=[],telegramBodies=[]
const capacityIds=Array.from({length:13},(_,i)=>String(2000000000+i))
let simulateCapacity=false,capacityCheckTime=0
let campaignId='333',unknown=false,peerAccess=true,directRoster=false
const code=(await build({stdin:{contents:`import app from './worker/index.ts';import {runScheduledAlerts} from './worker/alerts.ts';export default {...app,fetch:(r,e)=>new URL(r.url).pathname==='/__test_tick'?runScheduledAlerts(e,Number(new URL(r.url).searchParams.get('now'))||Date.now()).then(x=>Response.json(x)):app.fetch(r,e)}`,resolveDir:process.cwd(),sourcefile:'test-wrapper.ts'},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{modules:true,script:code,compatibilityDate:'2026-12-24',d1Databases:['DB'],bindings:{GOOGLE_ADS_ENABLED:'true',GOOGLE_ADS_DEVELOPER_TOKEN:'fake',ADS_TOKEN_KEY:key,GOOGLE_CLIENT_ID:'fake',GOOGLE_CLIENT_SECRET:'fake',ALERTS_ENABLED:'true',TELEGRAM_BOT_TOKEN:'12345:abcdefghijklmnopqrstuvwxyz0123456789',TELEGRAM_CHAT_ID:'-10012345'},serviceBindings:{ASSETS:async()=>new Response('demo')},outboundService:async req=>{
 const url=new URL(req.url),path=url.pathname
 if(url.hostname==='api.telegram.org'){const body=await req.json();if(path.endsWith('/getUpdates'))return Response.json({ok:true,result:[{message:{chat:{type:'supergroup',id:-10012345,title:'Team UA'}}},{message:{chat:{type:'private',id:123}}}]});assert(path.endsWith('/sendMessage'));assert.equal(body.chat_id,'-10012345');messages.push(body.text);telegramBodies.push(body);if(unknown)return Response.json({ok:false},{status:503});return Response.json({ok:true,result:{message_id:messages.length}})}
 assert.equal(url.hostname,'googleads.googleapis.com');assert(['Bearer token1','Bearer token2'].includes(req.headers.get('authorization')));assert(!path.includes('mutate'))
 if(path.endsWith('listAccessibleCustomers'))return Response.json({resourceNames:req.headers.get('authorization')==='Bearer token2'&&!peerAccess?[]:['customers/'+id]})
 const customer=path.split('/')[3]
 const {query:q}=await req.json();queries.push(q)
 if(q.includes('FROM customer_user_access'))return directRoster?Response.json({results:[{customerUserAccess:{emailAddress:users[2].email,accessRole:'STANDARD'}},{customerUserAccess:{emailAddress:'external@example.com',accessRole:'ADMIN'}}]}):Response.json({error:{message:'Admin access required'}},{status:403})
 if(q.includes('FROM customer LIMIT'))return Response.json({results:[{customer:{id:customer,descriptiveName:'Test UA',currencyCode:'USD',timeZone:'Asia/Bangkok',manager:false,status:'ENABLED'}}]})
 if(q.includes('campaign_budget.amount_micros')&&q.includes("app_id IN ('com.other.app')"))return Response.json({results:[]})
 if(q.includes('campaign_budget.amount_micros'))return Response.json({results:[{campaign:{id:campaignId,name:'CPI test',status:'ENABLED',appCampaignSetting:{appId:'com.test.app',appStore:'GOOGLE_APP_STORE',biddingStrategyGoalType:'OPTIMIZE_INSTALLS_TARGET_INSTALL_COST'},biddingStrategyType:'TARGET_CPA',targetCpa:{targetCpaMicros:'200000'},campaignBudget:'customers/'+id+'/campaignBudgets/11'},campaignBudget:{amountMicros:'100000000',explicitlyShared:false,period:'DAILY'}}]})
 const day=reportDay(simulateCapacity?capacityCheckTime:Date.now(),'Asia/Bangkok')
 assert(q.includes("segments.date = '"+day+"'"),q)
 if(q.includes('metrics.all_conversions'))return Response.json({results:[{campaign:{id:campaignId},segments:{conversionActionCategory:'DOWNLOAD'},metrics:{allConversions:25}}]})
 if(q.includes('segments.hour'))return Response.json({results:[]})
 if(q.includes('metrics.cost_micros'))return Response.json({results:[{campaign:{id:campaignId},segments:{date:day},metrics:{costMicros:simulateCapacity?'60000000':'101000000',conversionsValue:0,conversions:25}}]})
 throw Error('Unexpected synthetic query '+q)
}}]}))
try{
 const db=await mf.getD1Database('DB')
 for(const f of (await readdir('migrations')).filter(x=>x.endsWith('.sql')).sort())for(const stmt of (await readFile('migrations/'+f,'utf8')).split('\n').filter(x=>x.trim()&&!x.trim().startsWith('--')).join('\n').split(';').filter(x=>x.trim()))await db.prepare(stmt).run()
 for(const line of execFileSync(process.execPath,['--experimental-strip-types','tests/seed-local.ts'],{encoding:'utf8'}).trim().split('\n'))await db.prepare(line).run()
 for(let i=0;i<2;i++){const u=users[i],subject='test-google-sub-'+u.id;await db.prepare('INSERT INTO ads_credentials VALUES (?,?,?,?)').bind(u.id,u.email,subject,await seal(key,{user_id:u.id,email:u.email,subject},{access:'token'+(i+1),expires:Date.now()+3600000})).run()}
 const call=async(who,path,body)=>{const r=await mf.dispatchFetch('http://localhost/api/live/alerts/'+path,{method:body?'POST':'GET',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:'ua_session='+String(who).repeat(64)},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}}
 const tick=async()=>{await db.prepare('UPDATE alert_scheduler_guard SET until_at=0').run();await db.prepare('UPDATE alert_subscriptions SET next_due=0').run();return (await mf.dispatchFetch('http://localhost/__test_tick')).json()}
 assert.equal((await call(0,'status?customerId='+id)).status,401)
 const a=await call(1,'status?customerId='+id);assert.equal(a.status,200,JSON.stringify(a));assert.equal(a.body.configured,true);assert.deepEqual(a.body.verifiedEmails,[users[0].email,users[1].email].sort());assert.equal(a.body.teamPartial,true);assert(!a.body.verifiedEmails.includes(users[2].email))
 directRoster=true;const direct=await call(1,'status?customerId='+id);assert.deepEqual(direct.body.verifiedEmails,users.map(u=>u.email).sort());assert.equal(direct.body.teamPartial,false);assert(!direct.body.verifiedEmails.includes('external@example.com'));directRoster=false
 assert.equal((await call(2,'discover',{})).status,403)
 assert.deepEqual((await call(1,'discover',{})).body.chats,[{id:'-10012345',title:'Team UA'}])
 assert.equal((await call(1,'test',{})).body.status,'SENT');assert.equal(messages.length,1)
 const settings={...alertDefaults(),enabled:true}
 const payload={customerId:id,settings,revision:0}
 assert.equal((await call(1,'save',payload)).status,400)
 const p=await call(1,'preview',{customerId:id,settings});assert.equal(p.status,200,JSON.stringify(p));assert.equal(p.body.matches[0].rule,'cpiBudget');assert.equal(p.body.day,reportDay(p.body.checkedAt,'Asia/Bangkok'));assert.equal(messages.length,1)
 const selected={mode:'selected',packages:['com.test.app']}
 const missing={mode:'selected',packages:['com.other.app']}
 const empty=await call(1,'preview',{customerId:id,settings:{...settings,appScope:missing}})
 assert.equal(empty.body.campaignCount,0)
 assert.equal((await call(1,'save',{...payload,settings:{...settings,appScope:missing},consent:true})).status,400)
 const scoped=await call(1,'preview',{customerId:id,settings:{...settings,appScope:selected}})
 assert.equal(scoped.body.campaignCount,1)
 const saved=await call(1,'save',{...payload,settings:{...settings,appScope:selected},consent:true});assert.equal(saved.status,200,JSON.stringify(saved))
 assert.equal((await call(2,'save',{...payload,consent:true})).status,409)
 const beforeTick=Date.now()
 const t=await tick();assert.equal(t.status,'SENT',JSON.stringify(t));assert.equal(messages.length,2);assert(messages[1].includes('CPI · Chi vượt ngân sách'));for(const u of users.slice(0,2))assert(messages[1].includes('• '+u.email));assert(!messages[1].includes(users[2].email));assert.deepEqual(telegramBodies[1].entities.map(e=>messages[1].slice(e.offset,e.offset+e.length)),[users[0].email,users[1].email].sort())
 const {next_due}=await db.prepare('SELECT next_due FROM alert_subscriptions WHERE customer_id=?').bind(id).first()
 assert.equal(next_due,Math.floor(beforeTick/60000)*60000+ALERT_INTERVAL_MS)
 assert.equal((await tick()).matches,0);assert.equal(messages.length,2)
 const hist=await call(1,'status?customerId='+id);assert.equal(hist.body.events[0].status,'SENT');assert.deepEqual(hist.body.settings.appScope,selected)
 const {ruleVersion,...legacy}=settings
 await db.prepare('UPDATE alert_subscriptions SET settings=?').bind(JSON.stringify({...legacy,noResults:{minSpend:35}})).run()
 const upgrade=await call(1,'status?customerId='+id)
 assert.equal(upgrade.body.rulesChanged,true)
 assert.equal(upgrade.body.settings.enabled,false)
 assert.equal(upgrade.body.settings.zeroInstalls.minSpend,35)
 assert.equal(upgrade.body.events[0].status,'SENT')
 assert.equal((await tick()).status,'NO_DUE')
 assert.equal(messages.length,2)
 const resaved=await call(1,'save',{...payload,revision:upgrade.body.revision,consent:true})
 assert.equal(resaved.status,200,JSON.stringify(resaved))
 peerAccess=false;const revoked=await call(1,'status?customerId='+id);assert.deepEqual(revoked.body.verifiedEmails,[users[0].email]);assert.equal((await call(2,'status?customerId='+id)).status,403)
 campaignId='334';unknown=true
 assert.equal((await tick()).status,'UNKNOWN');assert.equal(messages.length,3);assert(!messages[2].includes(users[1].email))
 assert.equal((await tick()).matches,0);assert.equal(messages.length,3)
 unknown=false;peerAccess=true
 const other=await call(2,'status?customerId='+id);assert.equal(other.body.owned,false);assert.equal(other.body.events.length,0)
 await db.prepare('UPDATE alert_subscriptions SET destination_hash=?').bind('wrong').run()
 assert.equal((await tick()).status,'CONSENT_REQUIRED');assert.equal(messages.length,3)
 assert.equal((await call(1,'release',{customerId:id,confirm:'RELEASE_MONITORING'})).status,200)
 assert.equal((await tick()).status,'NO_DUE');assert.equal(messages.length,3)

 // Thirteen accounts start overdue together; later rounds should stay staggered with spare ticks.
 simulateCapacity=true
 const start=Math.floor(Date.now()/60000)*60000+60000
 const profile=JSON.stringify({...settings,adsVia:''})
 const owner=users[0],subject='test-google-sub-'+owner.id
 const destHash=await (await import('node:crypto')).webcrypto.subtle.digest('SHA-256',new TextEncoder().encode('-10012345'))
 const dest=Buffer.from(destHash).toString('hex')
 for(const cid of capacityIds){
  await db.prepare('INSERT INTO alert_subscriptions (customer_id,user_id,email,subject,settings,revision,enabled,destination_hash,next_due) VALUES (?,?,?,?,?,1,1,?,?)')
   .bind(cid,owner.id,owner.email,subject,profile,dest,start).run()
 }
 // One malformed enabled profile must consume at most its own slot, then yield.
 await db.prepare('UPDATE alert_subscriptions SET settings=? WHERE customer_id=?').bind(JSON.stringify({...settings,zeroInstalls:null}),capacityIds[0]).run()
 await db.prepare('UPDATE alert_scheduler_guard SET until_at=0').run()
 const grid=async now=>{
  capacityCheckTime=now
  return (await mf.dispatchFetch('http://localhost/__test_tick?now='+now)).json()
 }
 const bad=await grid(start)
 assert.equal(bad.status,'INVALID')
 assert.equal((await grid(start+1000)).status,'BUSY')
 await db.prepare('UPDATE alert_subscriptions SET settings=? WHERE customer_id=?').bind(profile,capacityIds[0]).run()
 const firstRound=new Map()
 const beforeCapacity=queries.length
 for(let i=1;i<30;i++){
  const now=start+i*60000
  const result=await grid(now)
  if(i===13||i===14||i===28||i===29){
   assert.equal(result.status,'NO_DUE',JSON.stringify({i,result}))
   continue
  }
  assert.equal(result.status,'OK',JSON.stringify({i,result}))
  const row=await db.prepare('SELECT customer_id,next_due FROM alert_subscriptions WHERE last_run=?').bind(now).first()
  assert.equal(row.next_due-now,ALERT_INTERVAL_MS)
  if(i<15)firstRound.set(row.customer_id,now)
  else if(i>15)assert.equal(now-firstRound.get(row.customer_id),ALERT_INTERVAL_MS)
 }
 assert.equal(firstRound.size,12)
 assert.equal(queries.length-beforeCapacity,25*4) // verify account, campaign config, cost and installs
 assert.equal(messages.length,3) // synthetic checks did not meet any alert rule
 console.log('PASS: 13 monitoring accounts, staggered 15-minute rounds, spare slots, duplicate tick and invalid configuration')
 console.log('Alert Worker integration: consent, authorization, Telegram discovery/test, read-only preview, scheduler, duplicate suppression, private history and release passed.')
}finally{await mf.dispose()}
