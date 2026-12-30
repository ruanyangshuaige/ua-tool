// Local only: actual workerd+D1 with all outbound requests intercepted.
// Never uses OAuth credentials, production D1, or Google Ads endpoints over the network.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {execFileSync,spawn} from 'node:child_process'
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare'
import {build} from 'esbuild'
import {seal} from '../worker/ads.ts'
import {initialState,newCampaign,autoBidding} from '../src/model.ts'
const occupied=['Test real CPI','Test real CPI (2)']
const id='1234567890',other='9876543210',key='a'.repeat(64),calls=[],mutations=[];let outcome='ok'
const identities=initialState().users
const code=(await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'})).outputFiles[0].text
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{modules:true,script:code,compatibilityDate:'2026-12-24',d1Databases:['DB'],bindings:{GOOGLE_ADS_ENABLED:'true',GOOGLE_ADS_WRITE_ENABLED:'true',GOOGLE_ADS_WRITE_EMAILS:identities[0].email,ADS_TOKEN_KEY:key,GOOGLE_CLIENT_ID:'fake',GOOGLE_CLIENT_SECRET:'fake'},serviceBindings:{ASSETS:async req=>{const path=new URL(req.url).pathname;try{const f=path.startsWith('/assets/')?'dist'+path:'dist/index.html';return new Response(await readFile(f),{headers:{'Content-Type':f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html'}})}catch{return new Response('not found',{status:404})}}},outboundService:async req=>{
 const url=new URL(req.url),token=req.headers.get('authorization'),path=url.pathname
 calls.push({token,path})
 assert.equal(url.hostname,'googleads.googleapis.com')
 const customer=token==='Bearer test-1'?id:token==='Bearer test-2'?other:''
 assert(customer)
 if(path.endsWith('listAccessibleCustomers'))return Response.json({resourceNames:['customers/'+customer]})
 const body=await req.json()
 if(path.endsWith('googleAds:mutate')){
  assert.equal(path,'/v26/customers/'+customer+'/googleAds:mutate');assert.equal(body.partialFailure,false);assert.equal(typeof body.validateOnly,'boolean')
  for(const op of body.mutateOperations){const kind=Object.keys(op)[0];if(['campaignOperation','adGroupOperation'].includes(kind))assert.equal(op[kind].create.status,'PAUSED');assert.deepEqual(Object.keys(op[kind]),['create'])}
  mutations.push({customer,body})
  if(body.validateOnly){if(outcome==='validation-error')return Response.json({error:{message:'Validation failed',details:[{errors:[{message:'Invalid campaign budget',errorCode:{budgetError:'INVALID_AMOUNT'},location:{fieldPathElements:[{fieldName:'mutate_operations',index:0}]}}]}]}},{status:400});return Response.json({})}
  if(outcome==='unknown')return Response.json({error:{message:'Upstream unavailable'}},{status:503})
  if(outcome==='reject')return Response.json({error:{message:'Rejected atomically'}},{status:400})
  return Response.json({mutateOperationResponses:body.mutateOperations.map((op,i)=>{const kind=Object.keys(op)[0].replace('Operation','');return {[kind+'Result']:{resourceName:'customers/'+customer+'/'+kind+'s/'+(1000+i)}}})})
 }
 assert.equal(path,'/v26/customers/'+customer+'/googleAds:search')
 const q=body.query
 if(q.includes('FROM customer LIMIT'))return Response.json({results:[{customer:{id:customer,descriptiveName:'Account '+customer,currencyCode:'USD',manager:false,timeZone:'Asia/Bangkok',status:'ENABLED'}}]})
 if(q.includes('FROM conversion_action'))return Response.json({results:[{conversionAction:{id:'1',name:'Google Play installs',appId:'com.demo.iptv',status:'ENABLED',type:'GOOGLE_PLAY_DOWNLOAD',primaryForGoal:true,ownerCustomer:'customers/'+customer,resourceName:'customers/'+customer+'/conversionActions/1'}},{conversionAction:{id:'2',name:'Firebase ad revenue',appId:'com.demo.iptv',status:'ENABLED',type:'FIREBASE_ANDROID_CUSTOM',primaryForGoal:true,firebaseSettings:{eventName:'ad_impression'},valueSettings:{alwaysUseDefaultValue:false,defaultValue:0},ownerCustomer:'customers/'+customer,resourceName:'customers/'+customer+'/conversionActions/2'}}]})
 if(q.includes('FROM geo_target_constant'))return Response.json({results:[{geoTargetConstant:{countryCode:'US',resourceName:'geoTargetConstants/2840',targetType:'Country',status:'ENABLED'}}]})
 if(q.includes('FROM language_constant'))return Response.json({results:[{languageConstant:{name:'English',code:'en',resourceName:'languageConstants/1000'}}]})
 if(q==='SELECT campaign.name FROM campaign WHERE campaign.status != REMOVED')return Response.json({results:occupied.map(name=>({campaign:{name}}))})
 if(q.includes('FROM ad_group WHERE')||q.includes('campaign.name IN'))return Response.json({results:[]})
 if(q.includes('campaign.advertising_channel_sub_type = APP_CAMPAIGN'))return Response.json({results:[{campaign:{id:'333',name:'Actual Existing App',status:'ENABLED',appCampaignSetting:{appId:'com.demo.iptv',appStore:'GOOGLE_APP_STORE'}}}]})
 if(q.includes('FROM campaign WHERE'))return Response.json({results:[{campaign:{appCampaignSetting:{appId:'com.demo.iptv',appStore:'GOOGLE_APP_STORE'}}}]})
 throw Error('Unexpected query '+q)
}}]}))
try{
 const db=await mf.getD1Database('DB')
 const sql=(await Promise.all(['0001_workspace.sql','0002_ads_read.sql','0003_live_builder.sql','0004_live_ui_preferences.sql','0005_ads_publish.sql'].map(x=>readFile('migrations/'+x,'utf8')))).join('\n')
 for(const line of sql.split('\n').filter(x=>x.trim()&&!x.trim().startsWith('--')).join('\n').split(';').filter(x=>x.trim()))await db.prepare(line).run()
 const seed=execFileSync(process.execPath,['--experimental-strip-types','tests/seed-local.ts'],{encoding:'utf8'}).trim()
 for(const line of seed.split('\n'))await db.prepare(line).run()
 for(let i=0;i<2;i++){const u=identities[i],subject='test-google-sub-'+u.id;await db.prepare('INSERT INTO ads_credentials VALUES (?,?,?,?)').bind(u.id,u.email,subject,await seal(key,{user_id:u.id,email:u.email,subject},{access:'test-'+(i+1),expires:Date.now()+3600000})).run()}
 const call=async(who,customerId,changes,revision)=>{const r=await mf.dispatchFetch('http://localhost/api/live/builder',{method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:'ua_session='+String(who).repeat(64)},body:JSON.stringify({customerId,changes,revision})});return {status:r.status,body:await r.json()}}
 assert.equal((await call(0,id)).status,401)
 const a=await call(1,id);assert.equal(a.status,200,JSON.stringify(a));assert.equal(a.body.state.accounts[0].id,'ads:'+id)
 assert.equal((await call(2,id)).status,403)
 const b=await call(2,other);assert.equal(b.status,200,JSON.stringify(b));assert.equal(b.body.state.accounts[0].id,'ads:'+other)

 const publish=async(who,path,body)=>{const r=await mf.dispatchFetch('http://localhost/api/live/publish/'+path,{method:body?'POST':'GET',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:'ua_session='+String(who).repeat(64)},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}}
 assert.equal((await publish(1,'status')).body.writeEnabled,true)
 assert.equal((await publish(2,'status')).body.writeEnabled,false)
 const makeDraft=async(who,snapshot,name,type='CPI')=>{const s=snapshot.body.state,account=s.accounts[0].id,app=s.apps[0].id,row=newCampaign({account,app,type,bid:type==='Roas'?'73':'0.2',nameOverride:name,status:'Enabled',...autoBidding(s.conversions,account,app,type)})
 const saved=await call(who,account.slice(4),[{kind:'draft',id:row.id,value:row}],snapshot.body.revision);assert.equal(saved.status,200,JSON.stringify(saved));return {saved,row}}
 const makeInput=(cid,saved,row)=>({customerId:cid,expectedRevision:saved.body.revision,mode:{kind:'campaigns',draftIds:[row.id]},images:{},nonPolitical:true})
 const d1=await makeDraft(1,a,'Test real CPI');let input=makeInput(id,d1.saved,d1.row)
 assert.equal((await publish(1,'create',{...input,validationId:crypto.randomUUID(),confirm:'CREATE_PAUSED'})).status,404)
 assert.equal(mutations.length,0)
 outcome='validation-error';let validation=await publish(1,'validate',input);assert.equal(validation.status,400,JSON.stringify(validation));assert.match(validation.body.error,/INVALID_AMOUNT/)
 outcome='ok';validation=await publish(1,'validate',input);assert.equal(validation.status,200,JSON.stringify(validation));assert.equal(validation.body.job.status,'VALIDATED');assert(mutations.every(x=>x.body.validateOnly))
 const ticket=validation.body.job.id
 assert.equal(validation.body.job.summary.campaigns[0].name,'Test real CPI (3)')
 occupied.push('Test real CPI (3)')
 const race=await publish(1,'create',{...input,validationId:ticket,confirm:'CREATE_PAUSED'})
 assert.equal(race.status,409)
 assert.equal(mutations.filter(x=>!x.body.validateOnly).length,0)
 occupied.pop()
 assert.equal((await publish(2,'create',{...input,validationId:ticket,confirm:'CREATE_PAUSED'})).status,403)
 assert.equal((await publish(1,'create',{...input,validationId:ticket,confirm:'wrong'})).status,400)
 // Changed selection cannot reuse validation, and stale plan revision is rejected.
 assert.equal((await publish(1,'create',{...input,expectedRevision:input.expectedRevision-1,validationId:ticket,confirm:'CREATE_PAUSED'})).status,409)
 assert.equal(mutations.filter(x=>!x.body.validateOnly).length,0)
 const requests=await Promise.all([publish(1,'create',{...input,validationId:ticket,confirm:'CREATE_PAUSED'}),publish(1,'create',{...input,validationId:ticket,confirm:'CREATE_PAUSED'})]);const real=requests.find(x=>x.body.job?.status==='CREATED');assert(real,JSON.stringify(requests));assert.equal(real.status,200);assert.equal(real.body.job.status,'CREATED',JSON.stringify(real));assert(real.body.job.receipt.some(x=>x.kind==='campaign'))
 assert.equal(mutations.filter(x=>!x.body.validateOnly).length,1)
 assert.equal(mutations.find(x=>!x.body.validateOnly).body.mutateOperations.find(x=>x.campaignOperation).campaignOperation.create.name,'Test real CPI (3)')
 const repeat=await publish(1,'create',{...input,validationId:ticket,confirm:'CREATE_PAUSED'});assert.equal(repeat.body.job.status,'CREATED');assert.equal(mutations.filter(x=>!x.body.validateOnly).length,1)
 assert.equal((await publish(1,'validate',input)).status,409)
 const list=await publish(1,'history?customerId='+id);assert.equal(list.body.jobs[0].id,ticket);assert.deepEqual((await publish(2,'history?customerId='+id)).body.jobs,[])
 // Successful creation archives only the published draft and keeps an exact reusable snapshot in the private job.
 assert.equal(list.body.jobs[0].summary.reusableDrafts[0].id,d1.row.id)
 const archived=await call(1,id);assert.equal(archived.status,200);assert(!archived.body.state.draft.some(c=>c.id===d1.row.id))
 const legacy={...d1.row,type:'Roas',bid:'70',nameOverride:'Legacy reused ID',...autoBidding(archived.body.state.conversions,d1.row.account,d1.row.app,'Roas')}
 const old=await call(1,id,[{kind:'draft',id:legacy.id,value:legacy}],archived.body.revision);assert.equal(old.status,200)
 const locked=await publish(1,'validate',makeInput(id,old,legacy));assert.equal(locked.status,409);assert.match(locked.body.error,/draft was already published/)
 const clean=await call(1,id,[{kind:'draft',id:legacy.id,value:null}],old.body.revision);assert.equal(clean.status,200,JSON.stringify(clean))
 // Separate groups on an enabled existing campaign are themselves PAUSED; no campaign or budget mutations.
 const realCamps=await publish(1,'campaigns?customerId='+id);assert.equal(realCamps.body.campaigns[0].id,'333')
 const groups={customerId:id,expectedRevision:clean.body.revision,mode:{kind:'groups',campaignId:'333',groups:[{id:'g-1',name:'New paused group',creativeId:'creative1'}]},images:{},nonPolitical:true}
 validation=await publish(1,'validate',groups);assert.equal(validation.status,200,JSON.stringify(validation));const g=await publish(1,'create',{...groups,validationId:validation.body.job.id,confirm:'CREATE_PAUSED'});assert.equal(g.body.job.status,'CREATED',JSON.stringify(g));assert(!mutations.at(-1).body.mutateOperations.some(x=>x.campaignOperation||x.campaignBudgetOperation))
 // Unknown outcome: permanent claim, no blind retry. Definitive rejection: claim released.
 const d2=await makeDraft(1,clean,'Test real CPI','Roas');input=makeInput(id,d2.saved,d2.row);validation=await publish(1,'validate',input);assert.equal(validation.status,200,JSON.stringify(validation));assert.equal(validation.body.job.summary.campaigns[0].name,'Test real CPI (4)');outcome='unknown';const unk=await publish(1,'create',{...input,validationId:validation.body.job.id,confirm:'CREATE_PAUSED'});assert.equal(unk.body.job.status,'UNKNOWN');outcome='ok';assert.equal((await publish(1,'validate',input)).status,409)
 const d3=await makeDraft(1,d2.saved,'Test rejected then retry');input=makeInput(id,d3.saved,d3.row);validation=await publish(1,'validate',input);assert.equal(validation.status,200,JSON.stringify(validation));outcome='reject';const rejected=await publish(1,'create',{...input,validationId:validation.body.job.id,confirm:'CREATE_PAUSED'});assert.equal(rejected.body.job.status,'REJECTED');outcome='ok';assert.equal((await publish(1,'validate',input)).status,200)
 // Validation still works for a whitelisted UA not allowed to write.
 const d4=await makeDraft(2,b,'Validate only UA');input=makeInput(other,d4.saved,d4.row);validation=await publish(2,'validate',input);assert.equal(validation.status,200,JSON.stringify(validation));assert.equal(validation.body.writeEnabled,false);assert.equal((await publish(2,'create',{...input,validationId:validation.body.job.id,confirm:'CREATE_PAUSED'})).status,403)
 assert.equal(mutations.filter(x=>!x.body.validateOnly).length,4)
 console.log('PASS: local Worker/D1, validate-only, write gates, forced PAUSED, actual receipt, duplicate lock, existing campaign groups, rejected vs unknown, UA isolation; all Google Ads responses synthetic')
}finally{await mf.dispose()}
