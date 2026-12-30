import {AdsReader,accessToken,configured,connection,PublishApiError,type AdsEnv} from './ads'
import {catalogState} from '../src/live-model'
import {RuleError} from '../src/sync-model'
import {type State,type User} from '../src/model'
import {makePlan,selectRows,requiredTargets,digest,receipts} from './publish-plan'
import {type PublishInput,type PublishJob,type PublishSummary,type PublishReceipt} from '../src/publish-types'
export interface PublishEnv extends AdsEnv{GOOGLE_ADS_WRITE_ENABLED?:string;GOOGLE_ADS_WRITE_EMAILS?:string}
type JobRow={id:string;user_id:string;email:string;customer_id:string;created_at:number;expires_at:number;plan_hash:string;status:PublishJob['status'];summary:string;receipt:string;error:string}
type Audit=(action:string,target:string,data:unknown)=>D1PreparedStatement
const read=(env:PublishEnv,u:User,id:string)=>env.DB.prepare('SELECT revision,data FROM live_builder WHERE user_id=? AND email=? AND customer_id=?').bind(u.id,u.email,id).first<{revision:number;data:string}>()
const job=(env:PublishEnv,u:User,id:string,cid:string)=>env.DB.prepare('SELECT * FROM ads_publish_jobs WHERE id=? AND user_id=? AND email=? AND customer_id=?').bind(id,u.id,u.email,cid).first<JobRow>()
const toJob=(r:JobRow):PublishJob=>({id:r.id,status:r.status,createdAt:r.created_at,expiresAt:r.expires_at,summary:JSON.parse(r.summary),receipt:JSON.parse(r.receipt),error:r.error})
const checkId=(id:any):string=>{if(typeof id!=='string'||!/^\d{10}$/.test(id))throw new RuleError('Invalid customer ID');return id}
export const writeEnabled=(env:PublishEnv,u:User)=>configured(env)&&env.GOOGLE_ADS_WRITE_ENABLED==='true'&&(!env.GOOGLE_ADS_WRITE_EMAILS||env.GOOGLE_ADS_WRITE_EMAILS.split(/[\s,;]+/).map(x=>x.trim().toLowerCase()).includes(u.email.toLowerCase()))
function parseInput(body:any):PublishInput{
 const customerId=checkId(body?.customerId)
 const mode=body?.mode,images=body?.images
 if(body?.nonPolitical!==true||!mode||!['campaigns','groups'].includes(mode.kind)||!images||typeof images!=='object'||Array.isArray(images)||Object.keys(images).length>100)throw new RuleError('Confirm non-political app advertising, select drafts and provide original assets.')
 if(mode.kind==='groups'&&(!/^\d{1,20}$/.test(String(mode.campaignId))||typeof mode.campaignId!=='string'||!Array.isArray(mode.groups)||mode.groups.some((g:any)=>!g||typeof g.id!=='string'||typeof g.name!=='string'||typeof g.creativeId!=='string')))throw new RuleError('Select an existing campaign and valid groups')
 return {customerId,mode:mode.kind==='campaigns'?{kind:'campaigns',draftIds:mode.draftIds}:{kind:'groups',campaignId:mode.campaignId,groups:mode.groups.map((g:any)=>({id:g.id,name:g.name,creativeId:g.creativeId}))},images,nonPolitical:true}
}
async function prepare(env:PublishEnv,u:User,shared:State,body:any){
 const input=parseInput(body),cid=input.customerId,row=await read(env,u,cid)
 if(!row)throw new RuleError('Open the verified account and save your draft first',409)
 if(!Number.isInteger(body.expectedRevision)||body.expectedRevision!==row.revision)throw new RuleError('Draft changed in another tab. Refresh, save and validate again.',409)
 const client=new AdsReader(await accessToken(env,u.id),env.GOOGLE_ADS_DEVELOPER_TOKEN)
 const catalog=await client.conversions(cid,true)
 const s=catalogState(catalog,u,shared,JSON.parse(row.data))
 const rows=selectRows(s,input),wanted=requiredTargets(s,rows),targets=await client.resolveTargets(catalog.account,wanted.geo,wanted.lang)
 const existing=input.mode.kind==='groups'?(await client.appCampaigns(catalog.account,input.mode.campaignId))[0]:undefined
 const taken:string[]=[]
 if(input.mode.kind==='campaigns'){
  const [google,claims]=await Promise.all([
   client.campaignNames(catalog.account),
   env.DB.prepare("SELECT c.claim_key,j.status FROM ads_publish_claims c JOIN ads_publish_jobs j ON j.id=c.job_id WHERE c.customer_id=? AND c.claim_key LIKE 'campaign:%'").bind(cid).all<{claim_key:string;status:string}>()
  ])
  // Never auto-suffix an uncertain/pending job. Existing collision checks must still block it.
  const blocked=new Set(claims.results.filter(c=>c.status!=='CREATED').map(c=>c.claim_key.slice(9)))
  taken.push(...google.filter(n=>!blocked.has(n.trim().toLowerCase())),...claims.results.filter(c=>c.status==='CREATED').map(c=>c.claim_key.slice(9)))
 }
 const plan=await makePlan(s,input,targets,existing,taken)
 const hash=await digest(JSON.stringify({customerId:cid,via:catalog.account.via,operations:plan.operations,claims:plan.claims,summary:plan.summary}))
 return {input,cid,row,client,account:catalog.account,plan,hash,existing}
}
async function namesAvailable(p:Awaited<ReturnType<typeof prepare>>){
 await p.client.checkNames(p.account,p.existing?p.plan.summary.campaigns[0].groups.map(g=>g.name):p.plan.summary.campaigns.map(c=>c.name),p.existing?.id)
}
export async function existingCampaigns(env:PublishEnv,u:User,cid:string){
 checkId(cid);const client=new AdsReader(await accessToken(env,u.id),env.GOOGLE_ADS_DEVELOPER_TOKEN),r=await client.verifiedAccount(cid),a=r.accounts[0]
 if(!a||a.manager||a.status!=='ENABLED')throw new RuleError('Advertiser account unavailable',403)
 return client.appCampaigns(a)
}
export async function publishHistory(env:PublishEnv,u:User,cid:string){
 checkId(cid)
 const rows=await env.DB.prepare("SELECT * FROM ads_publish_jobs WHERE user_id=? AND email=? AND customer_id=? AND status!='VALIDATED' ORDER BY created_at DESC LIMIT 50").bind(u.id,u.email,cid).all<JobRow>()
 return {jobs:rows.results.map(toJob),writeEnabled:writeEnabled(env,u)}
}
export async function validatePublish(env:PublishEnv,u:User,shared:State,body:any,reauth:()=>Promise<User>,audit:Audit){
 const p=await prepare(env,u,shared,body)
 const id=crypto.randomUUID(),now=Date.now()
 // No Google mutation on this route; validateOnly is set server-side, never from the client.
 try{
  const collision=await env.DB.prepare(`SELECT c.claim_key,j.status FROM ads_publish_claims c JOIN ads_publish_jobs j ON j.id=c.job_id WHERE c.customer_id=? AND c.claim_key IN (${p.plan.claims.map(()=>'?').join(',')}) ORDER BY CASE WHEN j.status IN ('UNKNOWN','CREATING') THEN 0 WHEN c.claim_key LIKE 'campaign:%' OR c.claim_key LIKE 'group:%' THEN 1 ELSE 2 END LIMIT 1`).bind(p.cid,...p.plan.claims).first<{claim_key:string;status:string}>()
  if(collision){
   if(collision.status==='UNKNOWN'||collision.status==='CREATING')throw new RuleError('A matching campaign or draft has an uncertain or pending creation. Check Real Google Ads jobs and the actual account. Do not retry or duplicate until reconciled.',409)
   if(collision.claim_key.startsWith('draft:'))throw new RuleError('This draft was already published. Duplicate as a new campaign (new draft ID), then remove the old draft. Check Google Ads first.',409)
   throw new RuleError('Campaign or ad group name already published: '+collision.claim_key.replace(/^(campaign:|group:[^:]+:)/,'')+'. Choose a distinct name only for an intentionally new campaign.',409)
  }
  await namesAvailable(p)
  await reauth()
  await p.client.publish(p.account,p.plan.operations,true,p.plan.labels)
 }catch(e){await audit('Google Ads validation failed',id,{customerId:p.cid,error:String((e as Error).message).slice(0,1000)}).run();if(e instanceof PublishApiError)throw new RuleError(e.message,400);throw e}
 await reauth()
 const current=await read(env,u,p.cid);if(current?.revision!==p.row.revision)throw new RuleError('Draft changed while validating; validate again.',409)
 const record:JobRow={id,user_id:u.id,email:u.email,customer_id:p.cid,created_at:now,expires_at:Date.now()+10*60*1000,plan_hash:p.hash,status:'VALIDATED',summary:JSON.stringify(p.plan.summary),receipt:'[]',error:''}
 await env.DB.batch([env.DB.prepare('INSERT INTO ads_publish_jobs VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(record.id,record.user_id,record.email,record.customer_id,record.created_at,record.expires_at,record.plan_hash,record.status,record.summary,record.receipt,record.error),audit('Google Ads validate_only passed',id,{customerId:p.cid,operations:p.plan.operations.length})])
 return {job:toJob(record),writeEnabled:writeEnabled(env,u)}
}
export async function createPublish(env:PublishEnv,u:User,shared:State,body:any,reauth:()=>Promise<User>,audit:Audit){
 if(!writeEnabled(env,u))throw new RuleError('Real creation is disabled for this email. Ask the administrator; validation is still available.',403)
 const cid=checkId(body?.customerId),id=body?.validationId
 if(typeof id!=='string'||!(/^[a-f0-9-]{36}$/.test(id))||body.confirm!=='CREATE_PAUSED')throw new RuleError('Explicit confirmation and validation are required')
 const validated=await job(env,u,id,cid)
 if(!validated)throw new RuleError('Validation not found for your identity and account',404)
 if(validated.status!=='VALIDATED')return {job:toJob(validated),writeEnabled:true}
 if(validated.expires_at<Date.now())throw new RuleError('Validation expired. Validate again.',409)
 const p=await prepare(env,u,shared,body)
 if(p.hash!==validated.plan_hash)throw new RuleError('Configuration or assets changed after validation. Validate again.',409)
 await namesAvailable(p)
 const actor=await reauth()
 if(!writeEnabled(env,actor)||!(await connection(env,u.id)).connected)throw new RuleError('Creation permission changed; reconnect or ask admin.',403)
 // Atomic D1 claim before any actual API write. A duplicate or concurrent request fails closed.
 try{
  await env.DB.batch([
   env.DB.prepare("UPDATE ads_publish_jobs SET status=CASE WHEN status='VALIDATED' AND expires_at>=? THEN 'CREATING' ELSE 'INVALID' END WHERE id=? AND user_id=? AND email=? AND customer_id=?").bind(Date.now(),id,u.id,u.email,cid),
   env.DB.prepare('UPDATE live_builder SET revision=CASE WHEN revision=? THEN revision ELSE -1 END WHERE user_id=? AND email=? AND customer_id=?').bind(p.row.revision,u.id,u.email,cid),
   env.DB.prepare('INSERT INTO ads_publish_claims VALUES '+p.plan.claims.map(()=>'(?,?,?)').join(',')).bind(...p.plan.claims.flatMap(k=>[cid,k,id])),
   audit('Google Ads create paused: started',id,{customerId:cid,campaigns:p.plan.summary.campaigns.length,groups:p.plan.summary.campaigns.reduce((n,c)=>n+c.groups.length,0)})
  ])
 }catch{throw new RuleError('Batch is already claimed, validation expired, or draft changed. Check real Job history; do not submit twice.',409)}
 let status:PublishJob['status']='UNKNOWN',receipt:PublishReceipt[]=[],error=''
 try{
  // Reauth once more immediately before outbound mutation. No retry even if response is lost.
  let latest:User;try{latest=await reauth();if(!writeEnabled(env,latest)||!(await connection(env,u.id)).connected)throw Error('Access revoked')}catch{throw new PublishApiError('Creation access revoked before sending to Google Ads.',true)}
  const result=await p.client.publish(p.account,p.plan.operations,false,p.plan.labels)
  receipt=receipts(result,p.plan.labels);status='CREATED'
 }catch(e){error=String((e as Error).message).slice(0,4500);status=e instanceof PublishApiError&&e.definitive?'REJECTED':'UNKNOWN';if(status==='UNKNOWN')error+='\nDo not retry. Verify the account in Google Ads; this batch may have been created.'}
 // Keep claims for CREATED and UNKNOWN, release only when atomic Google rejection is definitive.
 const updates=[env.DB.prepare('UPDATE ads_publish_jobs SET status=?,receipt=?,error=? WHERE id=?').bind(status,JSON.stringify(receipt),error,id),
  audit('Google Ads create paused: '+status,id,{customerId:cid,resources:receipt.filter(x=>['campaign','adGroup','adGroupAd'].includes(x.kind)),error:error.slice(0,1000)})]
 // Archive only the exact saved revision we published. Concurrent edits are never discarded.
 if(status==='CREATED'&&p.plan.draftIds.length){
  const original:State=JSON.parse(p.row.data),ids=new Set(p.plan.draftIds)
  const data=JSON.stringify({...original,draft:original.draft.filter(c=>!ids.has(c.id))})
  updates.push(env.DB.prepare('UPDATE live_builder SET data=?,revision=revision+1 WHERE user_id=? AND email=? AND customer_id=? AND revision=?').bind(data,u.id,u.email,cid,p.row.revision))
 }
 if(status==='REJECTED')updates.push(env.DB.prepare('DELETE FROM ads_publish_claims WHERE job_id=?').bind(id))
 try{await env.DB.batch(updates)}catch{throw new RuleError('Creation may have completed; receipt could not be saved. Check Google Ads and the CREATING job; do not retry.',503)}
 const finished=await job(env,u,id,cid)
 return {job:toJob(finished!),writeEnabled:true}
}
