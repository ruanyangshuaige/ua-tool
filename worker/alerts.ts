import {AdsReader,accessToken,configured,connection,type AdsEnv} from './ads'
import {RuleError} from '../src/sync-model'
import {digest} from './publish-plan'
import type {User} from '../src/model'
import type {Account} from '../src/ads-types'
import {ALERT_INTERVAL_MS,RULES,alertPackages,addAlertDefaults,alertDefaults,cleanSettings,validSettings,evaluateAlerts,notificationCandidates,RULE_LABEL,type AlertSettings,type AlertEvent,type AlertStatus,type Incident,type Candidate,type Evaluation} from '../src/alerts-model'

export interface AlertsEnv extends AdsEnv{ALERTS_ENABLED?:string;TELEGRAM_BOT_TOKEN?:string;TELEGRAM_CHAT_ID?:string}
type Sub={customer_id:string;user_id:string;email:string;subject:string;settings:string;revision:number;enabled:number;destination_hash:string;next_due:number;lease_until:number;run_token:string;last_run:number|null;last_status:string;last_error:string}
type IncidentRow={campaign_id:string;rule:Incident['rule'];last_window:string;active:number;last_sent:number;sent_window:string}
type EventRow={id:string;created_at:number;status:AlertEvent['status'];count:number;summary:string;error:string}
type Audit=(action:string,target:string,before:unknown,after:unknown)=>D1PreparedStatement
const tokenConfigured=(e:AlertsEnv)=>/^\d{4,20}:[A-Za-z0-9_-]{20,100}$/.test(e.TELEGRAM_BOT_TOKEN||'')
const botConfigured=(e:AlertsEnv)=>tokenConfigured(e)&&/^-\d{1,16}$/.test(e.TELEGRAM_CHAT_ID||'')
const destination=(e:AlertsEnv)=>digest(e.TELEGRAM_CHAT_ID||'')
const checkId=(id:unknown):string=>{if(typeof id!=='string'||!/^\d{10}$/.test(id))throw new RuleError('Invalid customer ID');return id}
const getSub=(e:AlertsEnv,id:string)=>e.DB.prepare('SELECT * FROM alert_subscriptions WHERE customer_id=?').bind(id).first<Sub>()
const publicError=(err:unknown)=>err instanceof RuleError?err.message.slice(0,300):'Monitoring check failed; retry at next scheduled window.'
async function linked(e:AlertsEnv,id:string,email:string){
 const row=await e.DB.prepare("SELECT g.subject,g.email,w.data FROM google_identities g JOIN workspace_items w ON w.kind='users' AND w.id=g.user_id WHERE g.user_id=? AND g.email=?").bind(id,email).first<{subject:string;email:string;data:string}>()
 if(!row)return null
 const u:User=JSON.parse(row.data)
 if(!u.active||u.email.toLowerCase()!==email.toLowerCase()||u.id!==id)return null
 return {user:u,subject:row.subject}
}
async function verify(e:AlertsEnv,u:User,id:string){
 const l=await linked(e,u.id,u.email)
 if(!l)throw new RuleError('Google identity unavailable',403)
 const verified=await verifyAdsAccount(e,u.id,id)
 return {...verified,subject:l.subject}
}
async function verifyAdsAccount(e:AlertsEnv,userId:string,id:string,route?:string,signal?:AbortSignal){
 const client=new AdsReader(await accessToken(e,userId,signal),e.GOOGLE_ADS_DEVELOPER_TOKEN,(input,init)=>fetch(input,{...init,signal}))
 const savedAccount=route!==undefined?await client.accountOnRoute(id,route):null
 const account=savedAccount??(await client.verifiedAccount(id)).accounts[0]
 if(!account||account.id!==id||account.manager||account.status!=='ENABLED')throw new RuleError('Google Ads account unavailable to this UA',403)
 return {client,account}
}
// Only active workspace members whose Ads access Google confirms are included.
// Do not disclose another user's account directory or emails that cannot be verified for this account.
async function verifiedTeam(e:AlertsEnv,actor:User,account:Account,verifiedClient:AdsReader,signal?:AbortSignal):Promise<{emails:string[];partial:boolean}>{
 const emails=new Set([actor.email.toLowerCase()])
 let partial=false
 try{
  const peers=(await e.DB.prepare("SELECT w.data,g.user_id AS linked_id,g.email AS linked_email,a.user_id AS connected_id FROM workspace_items w LEFT JOIN google_identities g ON g.user_id=w.id AND lower(g.email)=lower(json_extract(w.data,'$.email')) LEFT JOIN ads_credentials a ON a.user_id=g.user_id AND a.email=g.email AND a.subject=g.subject WHERE w.kind='users' AND json_extract(w.data,'$.active')=1 AND w.id<>? ORDER BY w.id LIMIT 5").bind(actor.id).all<{data:string;linked_id:string|null;linked_email:string|null;connected_id:string|null}>()).results
  if(peers.length>4)partial=true
  // Google Ads administrators may list confirmed direct shares, even if that UA has not connected the tool yet.
  // The provider roster is intersected with the workspace whitelist; external account users never leave the server.
  let direct=new Set<string>()
  try{direct=new Set(await verifiedClient.directAccessEmails(account))}catch{/* Standard users fall back to each UA's grant. */}
  for(const peer of peers.slice(0,4)){
   const u:User=JSON.parse(peer.data)
   if(u.active&&direct.has(u.email.toLowerCase())){emails.add(u.email.toLowerCase());continue}
   if(!u.active||!peer.linked_id||!peer.connected_id||u.id!==peer.linked_id||u.email.toLowerCase()!==peer.linked_email?.toLowerCase()){partial=true;continue}
   try{
    const client=new AdsReader(await accessToken(e,u.id,signal),e.GOOGLE_ADS_DEVELOPER_TOKEN,(input,init)=>fetch(input,{...init,signal}))
    const access=await client.sharedAccess(account.id)
    if(access==='verified'){
     // Recheck local identity and grant before including the email, in case of concurrent revocation.
     const current=await linked(e,u.id,u.email)
     if(current&&(await connection(e,u.id)).connected)emails.add(u.email.toLowerCase());else partial=true
    }else if(access==='unknown')partial=true
   }catch{partial=true}
  }
 }catch{partial=true}
 return {emails:[...emails].sort(),partial}
}
function toEvent(r:EventRow):AlertEvent{return {id:r.id,createdAt:r.created_at,status:r.status,count:r.count,summary:r.summary,error:r.error}}
export async function alertStatus(e:AlertsEnv,u:User,id:string):Promise<AlertStatus>{
 const [v,row]=await Promise.all([verify(e,u,id),getSub(e,id)]),owned=!!row&&row.user_id===u.id&&row.email===u.email&&row.subject===v.subject
 const team=await verifiedTeam(e,u,v.account,v.client)
 const events=owned?(await e.DB.prepare('SELECT id,created_at,status,count,summary,error FROM alert_events WHERE customer_id=? AND user_id=? AND email=? ORDER BY created_at DESC LIMIT 30').bind(id,u.id,u.email).all<EventRow>()).results.map(toEvent):[]
 const saved=owned?JSON.parse(row!.settings):null
 const rulesChanged=owned&&saved?.ruleVersion!==2
 const stored=owned?addAlertDefaults(saved):alertDefaults()
 if(!validSettings(stored))throw new RuleError('Saved monitoring settings are invalid.',409)
 return {configured:botConfigured(e),tokenConfigured:tokenConfigured(e),scheduledEnabled:e.ALERTS_ENABLED==='true',destinationChanged:!!row&&row.destination_hash!==await destination(e),rulesChanged,owner:row?.email||null,verifiedEmails:team.emails,teamPartial:team.partial,owned,settings:stored,revision:owned?row!.revision:0,currency:v.account.currency,timeZone:v.account.timeZone,nextDue:owned&&stored.enabled?Math.min(row!.next_due,row!.last_run===null?row!.next_due:row!.last_run+ALERT_INTERVAL_MS):null,lastRun:owned?row!.last_run:null,lastStatus:owned?(row!.last_status==='RUNNING'&&row!.lease_until<Date.now()?'INTERRUPTED':row!.last_status):'',lastError:owned?row!.last_error:'',events,isAdmin:u.role==='Admin'}
}
export async function saveAlertSettings(e:AlertsEnv,u:User,body:any,audit:Audit){
 const id=checkId(body?.customerId),s=addAlertDefaults(body?.settings)
 if(!validSettings(s)||!Number.isInteger(body.revision)||body.revision<0)throw new RuleError('Invalid alert settings. Check numeric limits.')
 const v=await verify(e,u,id),row=await getSub(e,id),settings={...cleanSettings(s),adsVia:v.account.via},now=Date.now(),dest=await destination(e)
 if(row&&(row.user_id!==u.id||row.email!==u.email||row.subject!==v.subject))throw new RuleError('Another UA owns the monitoring subscription for this account',409)
 if((row?.revision||0)!==body.revision)throw new RuleError('Settings changed in another tab. Refresh and try again.',409)
 if(settings.enabled&&(!botConfigured(e)||body.consent!==true))throw new RuleError('Configure Telegram and confirm that the destination group is authorized for this account.')
 if(settings.enabled&&!RULES.some(k=>settings[k].enabled))throw new RuleError('Enable at least one rule.')

 const packages=alertPackages(settings.appScope)
 if(settings.enabled){
  const catalog=await v.client.manageCampaigns(v.account,undefined,{packages})
  if(catalog.warnings.length||catalog.campaigns.length>100)throw new RuleError('Hãy chọn phạm vi có tối đa 100 campaign đang bật.')
  const enabledApps=new Set(catalog.campaigns.filter(c=>c.status==='ENABLED').map(c=>c.app))
  const missing=packages.filter(pkg=>!enabledApps.has(pkg))
  if(missing.length)throw new RuleError('App không có campaign Android đang bật trong tài khoản này: '+missing.join(', '))
 }
 const actor=await linked(e,u.id,u.email);if(!actor||actor.subject!==v.subject)throw new RuleError('Access revoked',403)
 const update=row?
  e.DB.prepare("UPDATE alert_subscriptions SET settings=?,revision=revision+1,enabled=?,destination_hash=?,next_due=?,lease_until=0,run_token='',last_status='',last_error='' WHERE customer_id=? AND user_id=? AND email=? AND subject=? AND revision=?").bind(JSON.stringify(settings),settings.enabled?1:0,dest,now,id,u.id,u.email,v.subject,row.revision):
  e.DB.prepare("INSERT OR IGNORE INTO alert_subscriptions (customer_id,user_id,email,subject,settings,revision,enabled,destination_hash,next_due) VALUES (?,?,?,?,?,1,?,?,?)").bind(id,u.id,u.email,v.subject,JSON.stringify(settings),settings.enabled?1:0,dest,now)
 const r=await update.run()
 if(!r.meta.changes)throw new RuleError('Settings changed in another tab. Refresh and try again.',409)
 await audit('Save monitoring rules',id,row?JSON.parse(row.settings):null,settings).run()
 return {ok:true,revision:(row?.revision||0)+1}
}
// Stop/release can never reveal campaign data. Owner may stop even after account access has been revoked.
// Admin may release only after verifying their own access to the same Google Ads account.
export async function releaseAlerts(e:AlertsEnv,u:User,body:any,audit:Audit){
 const id=checkId(body?.customerId),r=await getSub(e,id)
 if(!r)return {ok:true}
 const l=await linked(e,u.id,u.email),owner=l&&r.user_id===u.id&&r.email===u.email&&r.subject===l.subject
 if(!owner){if(u.role!=='Admin')throw new RuleError('Only the owner can release monitoring',403);await verify(e,u,id)}
 if(body.confirm!=='RELEASE_MONITORING')throw new RuleError('Confirm release')
 const result=await e.DB.prepare('DELETE FROM alert_subscriptions WHERE customer_id=? AND user_id=? AND revision=?').bind(id,r.user_id,r.revision).run()
 if(!result.meta.changes)throw new RuleError('Subscription changed. Refresh.',409)
 await audit('Release monitoring subscription',id,{owner:r.email},null).run()
 // Retain incident windows for dedup and history, never reuse old Google identity or credentials.
 return {ok:true}
}
export async function previewAlerts(e:AlertsEnv,u:User,body:any){
 const id=checkId(body?.customerId)
 const incoming=addAlertDefaults(body?.settings)
 if(!validSettings(incoming))throw new RuleError('Invalid alert settings')
 const v=await verify(e,u,id),settings=cleanSettings(incoming),data=await v.client.alertMetrics(v.account,settings,Date.now())
 return {matches:evaluateAlerts(data,settings).filter(x=>x.bad).slice(0,30),warnings:data.warnings,campaignCount:data.campaigns.length,day:data.day,currency:data.currency,timeZone:data.timeZone,checkedAt:Date.now()}
}
const until=(e:AlertsEnv,key:string,now:number,ms:number)=>e.DB.prepare('INSERT INTO alert_scheduler_guard(id,until_at) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET until_at=excluded.until_at WHERE alert_scheduler_guard.until_at<=?').bind(key,now+ms,now).run()
async function telegram(e:AlertsEnv,method:'sendMessage'|'getUpdates',body:unknown){
 if(!tokenConfigured(e))throw new RuleError('Configure TELEGRAM_BOT_TOKEN first')
 let response:Response
 try{response=await fetch('https://api.telegram.org/bot'+e.TELEGRAM_BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)})}
 catch{return {status:'UNKNOWN' as const,error:'Telegram transport failed; delivery may be unknown.',data:null}}
 let data:any;try{data=await response.json()}catch{return {status:'UNKNOWN' as const,error:'Telegram response unreadable.',data:null}}
 if(response.ok&&data?.ok===true&&(method==='sendMessage'?Number.isSafeInteger(data.result?.message_id):Array.isArray(data.result)))return {status:'SENT' as const,error:'',data:data.result}
 if(data?.ok===false&&[400,401,403,404,409,429].includes(response.status))return {status:'REJECTED' as const,error:'Telegram rejected request (HTTP '+response.status+'). Check bot token, group, permissions or rate limit.',data:null}
 return {status:'UNKNOWN' as const,error:'Telegram delivery outcome unknown (HTTP '+response.status+'). No automatic retry.',data:null}
}
export async function telegramAdmin(e:AlertsEnv,u:User,kind:string,audit:Audit){
 if(u.role!=='Admin')throw new RuleError('Admin only',403)
 const now=Date.now()
 if(kind==='discover'){
  if(!(await until(e,'telegram-discovery',now,30000)).meta.changes)throw new RuleError('Wait 30 seconds between discovery requests.',429)
  const r=await telegram(e,'getUpdates',{limit:100,timeout:0,allowed_updates:['message','my_chat_member']})
  if(r.status!=='SENT')throw new RuleError(r.error,502)
  const chats=new Map<string,{id:string;title:string}>()
  for(const update of Array.isArray(r.data)?r.data:[]){const c=update.message?.chat||update.my_chat_member?.chat;if(c&&['group','supergroup'].includes(c.type)&&/^-\d{1,16}$/.test(String(c.id)))chats.set(String(c.id),{id:String(c.id),title:String(c.title||'Group').slice(0,100)})}
  return {chats:[...chats.values()]}
 }
 if(kind==='test'){
  if(!botConfigured(e))throw new RuleError('Configure both Telegram secrets first.')
  if(!(await until(e,'telegram-test',now,300000)).meta.changes)throw new RuleError('Wait five minutes between test messages.',429)
  const r=await telegram(e,'sendMessage',{chat_id:e.TELEGRAM_CHAT_ID,text:'✅ UA Auto V1.8 — Telegram connection test. No Google Ads data or changes.',link_preview_options:{is_disabled:true}})
  await audit('Telegram connection test','Monitoring',null,{status:r.status}).run()
  return {status:r.status,error:r.error}
 }
 throw new RuleError('Unsupported Telegram action',404)
}
const safeText=(v:string,max:number)=>v.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max)
function buildMessage(account:{name:string;id:string;timeZone:string;currency:string},owner:User,team:{emails:string[];partial:boolean},candidates:Candidate[],remaining:number){
 const icon=(x:Candidate)=>x.kind==='RECOVERY'?'✅':x.evaluation.severity==='critical'?'🚨':x.evaluation.severity==='opportunity'?'📈':'⚠️'
 const head='UA Auto · Monitoring\n'+safeText(account.name,100)+' · '+account.id+' · '+account.timeZone+' / '+account.currency+'\n👥 UA WITH VERIFIED ADS ACCESS ('+team.emails.length+'):'+'\n'+team.emails.map(email=>'• '+safeText(email,254)).join('\n')+(team.partial?'\nSome team access could not be verified.':'')+'\nMonitoring coordinator: '+safeText(owner.email,254)
 const blocks=candidates.map(x=>{const e=x.evaluation;return icon(x)+' '+(x.kind==='RECOVERY'?'Resolved: ':'')+RULE_LABEL[e.rule]+'\n'+safeText(e.name,115)+' (#'+e.campaignId+')\n'+e.window+' · '+safeText(e.reason,260)})
 return [head,...blocks,'Google Ads metrics may be delayed; review before acting. No automatic edits.'+(remaining?' '+remaining+' additional item(s) deferred.':'')].join('\n\n')
}
const incidentSQL="INSERT INTO alert_incidents(customer_id,campaign_id,rule,last_window,active,last_sent,sent_window) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM alert_subscriptions WHERE customer_id=? AND revision=? AND run_token=? AND enabled=1 AND lease_until>?) ON CONFLICT(customer_id,campaign_id,rule) DO UPDATE SET last_window=excluded.last_window,active=excluded.active,last_sent=excluded.last_sent,sent_window=excluded.sent_window WHERE excluded.last_window>alert_incidents.last_window"
function incidentStmt(e:AlertsEnv,r:Sub,i:Incident,now:number){return e.DB.prepare(incidentSQL).bind(r.customer_id,i.campaignId,i.rule,i.lastWindow,i.active?1:0,i.lastSent,i.sentWindow,r.customer_id,r.revision,r.run_token,now)}
async function stillAuthorized(e:AlertsEnv,r:Sub){
 const current=await getSub(e,r.customer_id)
 if(!current||current.revision!==r.revision||current.run_token!==r.run_token||!current.enabled||current.lease_until<=Date.now()||current.destination_hash!==await destination(e)||e.ALERTS_ENABLED!=='true')return false
 const actor=await linked(e,r.user_id,r.email)
 return !!actor&&actor.subject===r.subject&&(await connection(e,r.user_id)).connected
}
async function finish(e:AlertsEnv,r:Sub,status:string,error:string,now:number,route?:string){
 await e.DB.prepare("UPDATE alert_subscriptions SET last_run=?,last_status=?,last_error=?,lease_until=0,run_token='',settings=CASE WHEN ? IS NULL THEN settings ELSE json_set(settings,'$.adsVia',?) END WHERE customer_id=? AND revision=? AND run_token=?")
  .bind(now,status,error.slice(0,500),route??null,route??null,r.customer_id,r.revision,r.run_token).run()
}
// One due account per tick, bounded Google queries and one Telegram digest. Never automatically changes Google Ads.
export async function runScheduledAlerts(e:AlertsEnv,now=Date.now(),scheduledTime=now){
 if(e.ALERTS_ENABLED!=='true'||!botConfigured(e)||!configured(e))return {status:'DISABLED'}
 // Durable guard stops duplicate cron invocations (including concurrent retries).
 const minute=60_000
 const slot=Math.floor(scheduledTime/minute)*minute
 if(!(await until(e,'cron',slot,minute)).meta.changes)return {status:'BUSY'}
 // Bring subscriptions saved with a longer interval onto the new cadence.
 const due="MIN(next_due,COALESCE(last_run+"+ALERT_INTERVAL_MS+",next_due))"
 const sub=await e.DB.prepare("SELECT * FROM alert_subscriptions WHERE enabled=1 AND "+due+"<=? AND lease_until<=? AND CASE WHEN json_valid(settings) THEN json_extract(settings,'$.ruleVersion')=2 ELSE 0 END ORDER BY "+due+",customer_id LIMIT 1").bind(now,now).first<Sub>()
 if(!sub)return {status:'NO_DUE'}
 const runToken=crypto.randomUUID(),lease=now+240000
 const claim=await e.DB.prepare("UPDATE alert_subscriptions SET run_token=?,lease_until=?,next_due=?,last_status='RUNNING',last_error='' WHERE customer_id=? AND enabled=1 AND revision=? AND "+due+"<=? AND lease_until<=?").bind(runToken,lease,Math.floor(now/minute)*minute+ALERT_INTERVAL_MS,sub.customer_id,sub.revision,now,now).run()
 if(!claim.meta.changes)return {status:'BUSY'}
 const r={...sub,run_token:runToken,lease_until:lease}
 try{
  const saved=JSON.parse(sub.settings)
  const s=addAlertDefaults(saved)
  if(!validSettings(s)){
   await finish(e,r,'INVALID','Cấu hình theo dõi không hợp lệ. Mở Monitoring & alerts để lưu lại.',now)
   return {status:'INVALID'}
  }
  const route=typeof saved.adsVia==='string'&&/^(\d{10})?$/.test(saved.adsVia)?saved.adsVia:undefined
  if(r.destination_hash!==await destination(e)){await finish(e,r,'CONSENT_REQUIRED','Telegram destination changed; owner must save rules and confirm again.',now);return {status:'CONSENT_REQUIRED'}}
  const l=await linked(e,r.user_id,r.email)
  if(!l||l.subject!==r.subject){await finish(e,r,'ACCESS_REVOKED','UA identity or access revoked.',now);return {status:'ACCESS_REVOKED'}}
  const signal=AbortSignal.timeout(40_000)
  const v=await verifyAdsAccount(e,l.user.id,r.customer_id,route,signal)
  const data=await v.client.alertMetrics(v.account,s,now),evaluations=evaluateAlerts(data,s)
  const old=(await e.DB.prepare('SELECT campaign_id,rule,last_window,active,last_sent,sent_window FROM alert_incidents WHERE customer_id=? AND (last_window>=? OR last_sent>=?)').bind(r.customer_id,data.day,now-86400000).all<IncidentRow>()).results.map(x=>({campaignId:x.campaign_id,rule:x.rule,lastWindow:x.last_window,active:!!x.active,lastSent:x.last_sent,sentWindow:x.sent_window}))
  const {candidates,quiet}=notificationCandidates(evaluations,old,s,now),selected=candidates.slice(0,8)
  // Avoid excessive D1 writes; quiet entries can be re-evaluated later. Only claimed/sent alerts consume cooldown.
  if(!selected.length){
   if(quiet.length)await e.DB.batch(quiet.slice(0,12).map(i=>incidentStmt(e,r,i,Date.now())))
   await finish(e,r,data.warnings.length?'PARTIAL':'OK',data.warnings.join(' '),now,v.account.via);return {status:'OK',matches:0}
  }
  if(!await stillAuthorized(e,r)){await finish(e,r,'ACCESS_REVOKED','Monitoring settings or access changed.',now);return {status:'ACCESS_REVOKED'}}
  // Only check team access when a digest will be sent, not on every monitoring tick.
  const team=await verifiedTeam(e,l.user,v.account,v.client,signal)
  let summary=buildMessage(v.account,l.user,team,selected,candidates.length-selected.length)
  while(summary.length>3900&&selected.length>1){selected.pop();summary=buildMessage(v.account,l.user,team,selected,candidates.length-selected.length)}
  const eventId=crypto.randomUUID(),claimNow=Date.now()
  const inserted=await e.DB.batch([
   e.DB.prepare("INSERT INTO alert_events(id,customer_id,user_id,email,created_at,status,count,summary,error) SELECT ?,?,?,?,?,'SENDING',?,? ,'' WHERE EXISTS (SELECT 1 FROM alert_subscriptions WHERE customer_id=? AND revision=? AND run_token=? AND enabled=1 AND lease_until>?)").bind(eventId,r.customer_id,r.user_id,r.email,now,selected.length,summary,r.customer_id,r.revision,r.run_token,claimNow),
   ...selected.map(x=>incidentStmt(e,r,x.incident,claimNow)),
   ...quiet.slice(0,12).map(i=>incidentStmt(e,r,i,claimNow))
  ])
  if(!inserted[0].meta.changes)return {status:'CANCELLED'}
  // Recheck current ownership, OAuth connection and destination after claim, immediately before external delivery.
  const entities=team.emails.map(email=>{const text=safeText(email,254);return {type:'bold',offset:summary.indexOf('• '+text)+2,length:text.length}}).filter(x=>x.offset>=2&&x.length>0)
  const result=await stillAuthorized(e,r)?await telegram(e,'sendMessage',{chat_id:e.TELEGRAM_CHAT_ID,text:summary,entities,link_preview_options:{is_disabled:true}}):{status:'REJECTED' as const,error:'Settings or account authorization changed before delivery.'}
  await e.DB.prepare('UPDATE alert_events SET status=?,error=? WHERE id=? AND status=\'SENDING\'').bind(result.status,result.error,eventId).run()
  await finish(e,r,result.status,[result.error,...data.warnings].filter(Boolean).join(' '),now,v.account.via)
  return {status:result.status,matches:selected.length}
 }catch(err){await finish(e,r,'ERROR',publicError(err),now);return {status:'ERROR'}}
}
