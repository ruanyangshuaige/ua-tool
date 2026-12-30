import {scheduledSources} from './spy-sync'
import {spyApi,notifySpy,type SpyEnv} from './spy'
import {alertStatus,saveAlertSettings,releaseAlerts,previewAlerts,telegramAdmin,runScheduledAlerts,type AlertsEnv} from './alerts'
import {manageRead,manageValidate,manageApply} from './manage'
import {validatePublish,createPublish,publishHistory,existingCampaigns,writeEnabled,type PublishEnv} from './publish'
import {PUBLISH_REQUEST_LIMIT} from '../src/publish-types'
import {validPreference} from '../src/live-preferences'
import {liveBuilder} from './live-builder'
import {ADS_SCOPE,configured,saveGrant,connection,disconnect,accessToken,AdsReader,type AdsEnv,type TokenResponse} from './ads'
import {verifyGoogleToken,type GoogleIdentity} from './google'
import {initialState,normalizeEmail,emailList,validEmail,uid,type State,type User,type Audit} from '../src/model'
import {emptyState,collections,idOf,visibleState,authorizeChanges,RuleError,type Snapshot,type Kind} from '../src/sync-model'
interface Env extends PublishEnv,AlertsEnv,SpyEnv{GOOGLE_ADS_MANAGE_ENABLED?:string;GOOGLE_ADS_MANAGE_EMAILS?:string;DB:D1Database;ASSETS:Fetcher;GOOGLE_CLIENT_ID?:string;GOOGLE_CLIENT_SECRET?:string;APP_ORIGIN?:string;BOOTSTRAP_ADMIN_EMAILS?:string}
const MAX_BODY=2_000_000
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const json=(v:unknown,status=200)=>Response.json(v,{status,headers})
const rand=()=>Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,'0')).join('')
const sha=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))).map(x=>x.toString(16).padStart(2,'0')).join('')
async function challenge(v:string){return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
const cookie=(req:Request,name:string)=>req.headers.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1)||''
const setCookie=(name:string,value:string,max:number,secure=true)=>name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+max+(secure?'; Secure':'')
const redirect=(url:string,cookies:string[]=[])=>{const h=new Headers({...headers,Location:url});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:303,headers:h})}
const stripped=(v:unknown)=>JSON.stringify(v??null,(k,x)=>k==='preview'?'[image thumbnail omitted]':x)
const auditStmt=(db:D1Database,actor:string,action:string,target:string,before:unknown,after:unknown)=>db.prepare('INSERT INTO audit_events VALUES (?,?,?,?,?,?,?)').bind(uid(),new Date().toISOString(),actor,action,target,stripped(before),stripped(after))
function config(env:Env,req:Request){const origin=env.APP_ORIGIN?.replace(/\/$/,'');if(!origin||!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET||origin!==new URL(req.url).origin||(!origin.startsWith('https://')&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)))throw new RuleError('Google login is not configured for this hostname. Ask the administrator.',503);return {origin,callback:origin+'/api/auth/callback',secure:origin.startsWith('https://')}}
async function seed(env:Env){
 if(await env.DB.prepare('SELECT id FROM workspace_meta WHERE id=1').first())return
 const emails=emailList(env.BOOTSTRAP_ADMIN_EMAILS||'')
 if(!emails.length||!emails.every(validEmail))throw new RuleError('Configure BOOTSTRAP_ADMIN_EMAILS before first login.',503)
 const s=initialState();s.users=emails.map(email=>({id:uid(),name:email.split('@')[0],email,role:'Admin',theme:'system',active:true}));s.accounts=s.accounts.map(a=>({...a,sharedEmails:emails.join(', '),users:''}));s.audit=[];s.jobs=[]
 try{await env.DB.batch([env.DB.prepare('INSERT INTO workspace_meta VALUES (1,0)'),...collections.flatMap(k=>(s[k] as any[]).map(v=>env.DB.prepare('INSERT INTO workspace_items VALUES (?,?,?)').bind(k,idOf(k,v),JSON.stringify(v))))])}catch(e){if(!await env.DB.prepare('SELECT id FROM workspace_meta WHERE id=1').first())throw e}
}
async function readState(db:D1Database,actor?:User):Promise<{revision:number;state:State}>{
 const [meta,items]=await db.batch([db.prepare('SELECT revision FROM workspace_meta WHERE id=1'),db.prepare('SELECT kind,id,data FROM workspace_items ORDER BY rowid')])
 if(!meta.results.length)throw new RuleError('Workspace not initialized. Sign in as bootstrap admin.',503)
 const state=emptyState();for(const row of items.results as {kind:Kind;id:string;data:string}[])if(collections.includes(row.kind))(state[row.kind] as any[]).push(JSON.parse(row.data))
 if(actor){const q=actor.role==='Admin'?db.prepare('SELECT * FROM audit_events ORDER BY date DESC,rowid DESC LIMIT 300'):db.prepare('SELECT * FROM audit_events WHERE actor=? ORDER BY date DESC,rowid DESC LIMIT 300').bind(actor.email)
 const r=await q.all<{id:string;date:string;actor:string;action:string;target:string;before_data:string;after_data:string}>();state.audit=r.results.map(a=>({id:a.id,date:a.date,user:a.actor,action:a.action,target:a.target,before:JSON.parse(a.before_data),after:JSON.parse(a.after_data)}))}
 return {revision:Number((meta.results[0] as {revision:number}).revision),state}
}
async function auth(req:Request,env:Env):Promise<User>{
 const token=cookie(req,'ua_session');if(!/^[a-f0-9]{64}$/.test(token))throw new RuleError('Sign in required',401)
 const row=await env.DB.prepare('SELECT user_id,email,subject FROM sessions WHERE token_hash=? AND expires>?').bind(await sha(token),Date.now()).first<{user_id:string;email:string;subject:string}>()
 if(!row)throw new RuleError('Session expired. Sign in again.',401)
 const r=await env.DB.prepare("SELECT data FROM workspace_items WHERE kind='users' AND id=?").bind(row.user_id).first<{data:string}>()
 const u=r?JSON.parse(r.data) as User:null
 if(!u||!u.active||normalizeEmail(u.email)!==row.email)throw new RuleError('Access revoked',403)
 const linked=await env.DB.prepare('SELECT subject,email FROM google_identities WHERE user_id=?').bind(u.id).first<{subject:string;email:string}>()
 if(!linked||linked.subject!==row.subject||linked.email!==row.email)throw new RuleError('Identity changed. Sign in again.',403)
 return u
}
async function snapshot(env:Env,u:User):Promise<Snapshot>{const {state,revision}=await readState(env.DB,u);const current=state.users.find(x=>x.id===u.id&&x.active&&x.email===u.email);if(!current)throw new RuleError('Access revoked',403);return {state:visibleState(state,current),revision,userId:current.id}}
async function callback(req:Request,env:Env){
 const c=config(env,req),u=new URL(req.url),state=cookie(req,'ua_oauth_state'),verifier=cookie(req,'ua_oauth_pkce'),clear=[setCookie('ua_oauth_state','',0,c.secure),setCookie('ua_oauth_pkce','',0,c.secure)]
 if(!state||!verifier||u.searchParams.get('state')!==state||!u.searchParams.get('code'))return redirect('/?auth_error=login_cancelled',clear)
 const tokenRes=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID!,client_secret:env.GOOGLE_CLIENT_SECRET!,code:u.searchParams.get('code')!,code_verifier:verifier,grant_type:'authorization_code',redirect_uri:c.callback})})
 if(!tokenRes.ok)return redirect('/?auth_error=google_exchange_failed',clear)
 const token=await tokenRes.json<TokenResponse>();if(!token.id_token)return redirect('/?auth_error=google_exchange_failed',clear)
 let p:GoogleIdentity
 try{const keysRes=await fetch('https://www.googleapis.com/oauth2/v3/certs');if(!keysRes.ok)throw Error('Google signing keys unavailable');const keys=await keysRes.json<{keys:JsonWebKey[]}>();p=await verifyGoogleToken(token.id_token,env.GOOGLE_CLIENT_ID!,state,keys.keys)}catch{return redirect('/?auth_error=google_identity_failed',clear)}
 const email=normalizeEmail(p.email||'');if(!p.email_verified||!p.sub||!validEmail(email)||(!email.endsWith('@gmail.com')&&!p.hd))return redirect('/?auth_error=verified_google_workspace_or_gmail_required',clear)
 await seed(env)
 const {state:workspace}=await readState(env.DB)
 const user=workspace.users.find(x=>x.active&&normalizeEmail(x.email)===email)
 if(!user)return redirect('/?auth_error=email_not_allowed',clear)
 const linked=await env.DB.prepare('SELECT subject,email FROM google_identities WHERE user_id=?').bind(user.id).first<{subject:string;email:string}>()
 if(linked&&(linked.subject!==p.sub||linked.email!==email))return redirect('/?auth_error=identity_mismatch',clear)
 if(!linked){try{await env.DB.prepare('INSERT INTO google_identities VALUES (?,?,?)').bind(user.id,email,p.sub).run()}catch{return redirect('/?auth_error=identity_mismatch',clear)}}
 // Persist only a grant issued alongside this verified, whitelisted Google identity.
 if(configured(env)){try{await saveGrant(env,{user_id:user.id,email,subject:p.sub},token)}catch{return redirect('/?auth_error=ads_storage_failed',clear)}}
 const session=rand()
 await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(Date.now()),env.DB.prepare('INSERT INTO sessions VALUES (?,?,?,?,?)').bind(await sha(session),user.id,email,p.sub,Date.now()+8*3600_000),auditStmt(env.DB,email,'Sign in (Google)','Workspace',null,user.role),auditStmt(env.DB,email,'Sync Ads accounts (mock)',email,null,workspace.accounts.filter(a=>emailList(a.sharedEmails||'').includes(email)).map(a=>a.customerId))])
 return redirect('/',[...clear,setCookie('ua_session',session,8*3600,c.secure)])
}
async function api(req:Request,env:Env):Promise<Response>{
 const url=new URL(req.url),path=url.pathname
 if(path==='/api/auth/start'&&req.method==='GET'){
  const c=config(env,req),state=rand(),verifier=rand(),query=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID!,redirect_uri:c.callback,response_type:'code',scope:'openid email profile',state,nonce:state,code_challenge:await challenge(verifier),code_challenge_method:'S256',prompt:'select_account'})
  if(configured(env)&&url.searchParams.get('basic')!=='1'){
   query.set('scope','openid email profile '+ADS_SCOPE);query.set('access_type','offline');query.set('include_granted_scopes','true')
   if(url.searchParams.get('ads')==='consent')query.set('prompt','consent select_account')
  }
  return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+query,[setCookie('ua_oauth_state',state,600,c.secure),setCookie('ua_oauth_pkce',verifier,600,c.secure)])
 }
 if(path==='/api/auth/callback'&&req.method==='GET')return callback(req,env)
 if(req.method==='POST'&&(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json')))throw new RuleError('Invalid request origin or content type',403)
 if(path==='/api/auth/logout'&&req.method==='POST'){
  const token=cookie(req,'ua_session');let user:User|undefined;try{user=await auth(req,env)}catch{}
  if(token){const stmts=[env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(token))];if(user)stmts.push(auditStmt(env.DB,user.email,'Sign out','Workspace',null,null));await env.DB.batch(stmts)}
  return new Response(JSON.stringify({ok:true}),{headers:{...headers,'Content-Type':'application/json','Set-Cookie':setCookie('ua_session','',0,url.protocol==='https:')}})
 }
 const user=await auth(req,env)
 if(path==='/api/spy')return spyApi(req,env,user)
 if(path==='/api/ads/status'&&req.method==='GET')return json(await connection(env,user.id))
 if(path==='/api/ads/disconnect'&&req.method==='POST'){await disconnect(env,user.id);await auditStmt(env.DB,user.email,'Disconnect Google Ads','Google Ads',null,null).run();return json({ok:true})}
 if((path==='/api/ads/accounts'||path==='/api/ads/conversions')&&req.method==='POST'){
  let id='';if(path.endsWith('/conversions')){const body=await req.json<{customerId?:string}>();id=body.customerId||'';if(!/^\d{10}$/.test(id))throw new RuleError('Invalid customer ID')}
  const client=new AdsReader(await accessToken(env,user.id),env.GOOGLE_ADS_DEVELOPER_TOKEN)
  if(id){const result=await client.conversions(id);await auth(req,env);await auditStmt(env.DB,user.email,'Read Google Ads conversions','Google Ads',null,{count:result.conversions.length,partial:result.warnings.length>0}).run();return json(result)}
  const result=await client.accounts();await auth(req,env);await auditStmt(env.DB,user.email,'Sync Google Ads accounts (live)','Google Ads',null,{count:result.accounts.length,partial:result.warnings.length>0}).run();return json(result)
 }
 if(path==='/api/live/preferences'&&req.method==='GET'){
  const rows=await env.DB.prepare('SELECT data FROM live_ui_preferences WHERE user_id=? AND email=? ORDER BY updated_at DESC').bind(user.id,user.email).all<{data:string}>()
  return json({preferences:rows.results.map(r=>JSON.parse(r.data)).filter(validPreference)})
 }
 if(path==='/api/live/preferences'&&req.method==='POST'){
  const raw=await req.text();if(raw.length>2048)throw new RuleError('Preference too large',413)
  let p:any;try{p=JSON.parse(raw)}catch{throw new RuleError('Invalid JSON')}
  if(!validPreference(p))throw new RuleError('Invalid preferences')
  if(!(await connection(env,user.id)).connected)throw new RuleError('Connect Google Ads first',409)
  const row=await env.DB.prepare('SELECT data FROM live_builder WHERE user_id=? AND email=? AND customer_id=?').bind(user.id,user.email,p.customerId).first<{data:string}>()
  const state:State|undefined=row?JSON.parse(row.data):undefined
  if(!state||state.accounts[0]?.id!=='ads:'+p.customerId||p.appId&&!state.apps.some(a=>a.id===p.appId&&a.available!==false))throw new RuleError('Open verified account/app first',403)
  await auth(req,env)
  const {customerId,appId,strategy,targetEnabled,cpiBid,roasBid,quick}=p
  await env.DB.prepare('INSERT INTO live_ui_preferences VALUES (?,?,?,?,?) ON CONFLICT(user_id,email,customer_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at').bind(user.id,user.email,customerId,JSON.stringify({customerId,appId,strategy,targetEnabled,cpiBid,roasBid,...(quick?{quick:{market:quick.market,creative:quick.creative,budget:quick.budget,groups:quick.groups,language:quick.language}}:{})}),Date.now()).run()
  return json({ok:true})
 }
 if(path.startsWith('/api/live/alerts/')){
  const kind=path.slice('/api/live/alerts/'.length),audit=(action:string,target:string,before:unknown,after:unknown)=>auditStmt(env.DB,user.email,action,target,before,after)
  if(kind==='status'&&req.method==='GET')return json(await alertStatus(env,user,url.searchParams.get('customerId')||''))
  if(req.method==='POST'&&['save','release','preview','discover','test'].includes(kind)){
   const raw=await req.text();if(raw.length>24000)throw new RuleError('Alerts request too large',413);let body:any;try{body=JSON.parse(raw)}catch{throw new RuleError('Invalid JSON')}
   if(kind==='discover'||kind==='test')return json(await telegramAdmin(env,user,kind,audit))
   return json(kind==='save'?await saveAlertSettings(env,user,body,audit):kind==='release'?await releaseAlerts(env,user,body,audit):await previewAlerts(env,user,body))
  }
  throw new RuleError('Unsupported monitoring route',404)
 }
 if(path.startsWith('/api/live/manage/')){
  const kind=path.slice('/api/live/manage/'.length),audit=(action:string,target:string,data:unknown)=>auditStmt(env.DB,user.email,action,target,null,data)
  if(req.method==='GET'&&['campaigns','groups','history'].includes(kind)){const result=await manageRead(env,user,kind,url.searchParams);await auth(req,env);return json(result)}
  if(req.method==='POST'&&['validate','apply'].includes(kind)){const raw=await req.text();if(raw.length>20000)throw new RuleError('Management request too large',413);let body:any;try{body=JSON.parse(raw)}catch{throw new RuleError('Invalid JSON')}
   return json(kind==='validate'?await manageValidate(env,user,body,()=>auth(req,env),audit):await manageApply(env,user,body,()=>auth(req,env),audit))}
  throw new RuleError('Unsupported management route',404)
 }
 if(path==='/api/live/publish/status'&&req.method==='GET')return json({writeEnabled:writeEnabled(env,user)})
 if(path==='/api/live/publish/history'&&req.method==='GET')return json(await publishHistory(env,user,url.searchParams.get('customerId')||''))
 if(path==='/api/live/publish/campaigns'&&req.method==='GET')return json({campaigns:await existingCampaigns(env,user,url.searchParams.get('customerId')||'')})
 if((path==='/api/live/publish/validate'||path==='/api/live/publish/create')&&req.method==='POST'){
  if(Number(req.headers.get('Content-Length')||0)>PUBLISH_REQUEST_LIMIT)throw new RuleError('Split the batch: request exceeds 12 MiB',413)
  const raw=await req.text();if(raw.length>PUBLISH_REQUEST_LIMIT)throw new RuleError('Split the batch: request exceeds 12 MiB',413)
  let body:any;try{body=JSON.parse(raw)}catch{throw new RuleError('Invalid JSON')}
  const {state}=await readState(env.DB),audit=(action:string,target:string,data:unknown)=>auditStmt(env.DB,user.email,action,target,null,data)
  return json(path.endsWith('/validate')?await validatePublish(env,user,state,body,()=>auth(req,env),audit):await createPublish(env,user,state,body,()=>auth(req,env),audit))
 }
 if(path==='/api/live/builder'&&req.method==='POST'){
  const raw=await req.text();if(new TextEncoder().encode(raw).length>MAX_BODY)throw new RuleError('Update exceeds 2 MB',413)
  let body:any;try{body=JSON.parse(raw)}catch{throw new RuleError('Invalid JSON')}
  const {state}=await readState(env.DB)
  const result=await liveBuilder(env,user,state,body,()=>auth(req,env),(action,count)=>auditStmt(env.DB,user.email,action,'Private live plan',null,{changes:count}))
  return json(result.snapshot)
 }
 if(path==='/api/workspace'&&req.method==='GET')return json(await snapshot(env,user))
 if(path==='/api/sync-accounts'&&req.method==='POST'){const snap=await snapshot(env,user);await auditStmt(env.DB,user.email,'Sync Ads accounts (mock)',user.email,null,snap.state.accounts.filter(a=>emailList(a.sharedEmails||'').includes(user.email)).map(a=>a.customerId)).run();return json(await snapshot(env,user))}
 if(path==='/api/workspace'&&req.method==='POST'){
  const length=Number(req.headers.get('Content-Length')||0);if(length>MAX_BODY)throw new RuleError('Update exceeds 2 MB',413)
  const raw=await req.text();if(new TextEncoder().encode(raw).length>MAX_BODY)throw new RuleError('Update exceeds 2 MB',413)
  let body:any;try{body=JSON.parse(raw)}catch{throw new RuleError('Invalid JSON')}
  const {state,revision}=await readState(env.DB),current=state.users.find(x=>x.id===user.id&&x.active&&x.email===user.email);if(!current)throw new RuleError('Access revoked',403)
  if(body.revision!==revision)throw new RuleError('Another UA changed the workspace. Refresh and retry.',409)
  const {changes}=authorizeChanges(state,current,body.changes)
  const statements=[env.DB.prepare('UPDATE workspace_meta SET revision=CASE WHEN revision=? THEN revision+1 ELSE -1 END WHERE id=1').bind(revision)]
  for(const {kind,id,value} of changes){
   const old=(state[kind] as any[]).find(v=>idOf(kind,v)===id)
   statements.push(value===null?env.DB.prepare('DELETE FROM workspace_items WHERE kind=? AND id=?').bind(kind,id):env.DB.prepare('INSERT INTO workspace_items (kind,id,data) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').bind(kind,id,JSON.stringify(value)))
   if(kind==='users'&&old){const next=value as User|null;if(!next||!next.active||next.email!==old.email||next.role!==old.role)statements.push(env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id));if(!next||!next.active||next.email!==old.email)statements.push(env.DB.prepare('DELETE FROM ads_credentials WHERE user_id=?').bind(id));if(!next||next.email!==old.email){statements.push(env.DB.prepare('DELETE FROM google_identities WHERE user_id=?').bind(id));statements.push(env.DB.prepare('DELETE FROM live_builder WHERE user_id=?').bind(id));statements.push(env.DB.prepare('DELETE FROM live_ui_preferences WHERE user_id=?').bind(id))}}
   statements.push(auditStmt(env.DB,current.email,(value===null?'Delete ':old?'Update ':'Create ')+kind,id,old,value))
  }
  try{await env.DB.batch(statements)}catch(e){const m=await env.DB.prepare('SELECT revision FROM workspace_meta WHERE id=1').first<{revision:number}>();if(m?.revision!==revision)throw new RuleError('Another UA changed the workspace. Refresh and retry.',409);throw e}
  return json(await snapshot(env,current))
 }
 throw new RuleError('Not found',404)
}
export default {async scheduled(_controller:ScheduledController,env:Env,ctx:ExecutionContext){if(Math.floor(_controller.scheduledTime/60000)%2===0)ctx.waitUntil(scheduledSources(env).catch(()=>console.error("Spy sync failed")));if(Math.floor(_controller.scheduledTime/60000)%360===0)ctx.waitUntil(notifySpy(env).catch(()=>console.error("Spy notification failed")));ctx.waitUntil(runScheduledAlerts(env,Date.now(),_controller.scheduledTime).catch(()=>console.error("Monitoring scheduler failed; check D1 migration and quota.")))},async fetch(req:Request,env:Env):Promise<Response>{
 try{if(new URL(req.url).pathname.startsWith('/api/'))return await api(req,env);return env.ASSETS.fetch(req)}
 catch(e){if(e instanceof RuleError)return json({error:e.message},e.status);console.error('UA workspace operation failed',e instanceof Error?e.message.slice(0,200):'unknown');return json({error:'Workspace unavailable. Check D1 binding, schema and free-plan limits.'},503)}
}}
