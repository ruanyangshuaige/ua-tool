import {accessToken,AdsReader,connection,PublishApiError} from './ads'
import {writeEnabled,type PublishEnv} from './publish'
import {RuleError} from '../src/sync-model'
import {digest} from './publish-plan'
import {customerId,campaignId,parseManage,reportRange,makeEditPlan} from './manage-plan'
import type {ManageJob} from '../src/manage-model'
import type {User} from '../src/model'
type Env=PublishEnv&{GOOGLE_ADS_MANAGE_ENABLED?:string;GOOGLE_ADS_MANAGE_EMAILS?:string}
type Audit=(action:string,target:string,data:unknown)=>D1PreparedStatement
type Row={id:string;user_id:string;email:string;customer_id:string;created_at:number;expires_at:number;plan_hash:string;status:ManageJob['status'];summary:string;error:string}
const enabled=(e:Env,u:User)=>e.GOOGLE_ADS_MANAGE_ENABLED==='true'&&writeEnabled(e,u)&&(!e.GOOGLE_ADS_MANAGE_EMAILS||e.GOOGLE_ADS_MANAGE_EMAILS.split(/[\s,;]+/).map(x=>x.trim().toLowerCase()).includes(u.email.toLowerCase()))
const job=(e:Env,u:User,cid:string,id:string)=>e.DB.prepare('SELECT * FROM ads_manage_jobs WHERE id=? AND user_id=? AND email=? AND customer_id=?').bind(id,u.id,u.email,cid).first<Row>()
const toJob=(r:Row):ManageJob=>({id:r.id,createdAt:r.created_at,expiresAt:r.expires_at,status:r.status,rows:JSON.parse(r.summary),error:r.error})
async function verified(e:Env,u:User,cid:string){
 const client=new AdsReader(await accessToken(e,u.id),e.GOOGLE_ADS_DEVELOPER_TOKEN),r=await client.verifiedAccount(cid),a=r.accounts[0]
 if(!a||a.id!==cid||a.manager||a.status!=='ENABLED')throw new RuleError('Advertiser account unavailable',403)
 return {client,a}
}
export async function manageRead(e:Env,u:User,kind:string,params:URLSearchParams){
 const cid=customerId(params.get('customerId')), {client,a}=await verified(e,u,cid)
 if(kind==='campaigns'){const range=reportRange(params);return {...await client.manageReport(a,range),currency:a.currency,timeZone:a.timeZone,writeEnabled:enabled(e,u),range,fetchedAt:Date.now()}}
 if(kind==='groups'){const id=params.get('campaignId');if(!campaignId(id))throw new RuleError('Invalid campaign ID');return client.manageGroups(a,id)}
 if(kind==='history'){const rows=await e.DB.prepare("SELECT * FROM ads_manage_jobs WHERE user_id=? AND email=? AND customer_id=? AND status!='VALIDATED' ORDER BY created_at DESC LIMIT 50").bind(u.id,u.email,cid).all<Row>();return {jobs:rows.results.map(toJob)}}
 throw new RuleError('Unsupported management route',404)
}
async function prepare(e:Env,u:User,body:unknown){
 const input=parseManage(body), {client,a}=await verified(e,u,input.customerId),r=await client.manageCampaigns(a,input.ids)
 if(r.warnings.length)throw new RuleError('Campaign lookup was partial; cannot edit safely',409)
 const plan=makeEditPlan(input,r.campaigns),hash=await digest(JSON.stringify({input,via:a.via,operations:plan.operations,fingerprint:plan.fingerprint}))
 return {input,client,a,plan,hash}
}
async function checkClaims(e:Env,p:Awaited<ReturnType<typeof prepare>>){
 const c=await e.DB.prepare('SELECT campaign_id FROM ads_manage_claims WHERE customer_id=? AND campaign_id IN ('+p.input.ids.map(()=>'?').join(',')+') LIMIT 1').bind(p.input.customerId,...p.input.ids).first()
 if(c)throw new RuleError('A matching campaign has a pending or unknown update. Check edit history and Google Ads. Do not retry.',409)
}
export async function manageValidate(e:Env,u:User,body:any,reauth:()=>Promise<User>,audit:Audit){
 const p=await prepare(e,u,body),id=crypto.randomUUID(),now=Date.now()
 await checkClaims(e,p)
 try{await reauth();await p.client.editCampaigns(p.a,p.plan.operations,true)}catch(err){await audit('Google Ads edit validation failed',id,{customerId:p.a.id,error:String((err as Error).message).slice(0,1000)}).run();if(err instanceof PublishApiError)throw new RuleError(err.message,400);throw err}
 await reauth()
 const r:Row={id,user_id:u.id,email:u.email,customer_id:p.a.id,created_at:now,expires_at:Date.now()+5*60*1000,plan_hash:p.hash,status:'VALIDATED',summary:JSON.stringify(p.plan.rows),error:''}
 await e.DB.batch([e.DB.prepare('INSERT INTO ads_manage_jobs VALUES (?,?,?,?,?,?,?,?,?,?)').bind(r.id,r.user_id,r.email,r.customer_id,r.created_at,r.expires_at,r.plan_hash,r.status,r.summary,r.error),audit('Google Ads edit validate_only passed',id,{customerId:p.a.id,rows:p.plan.rows})])
 return {job:toJob(r),writeEnabled:enabled(e,u)}
}
export async function manageApply(e:Env,u:User,body:any,reauth:()=>Promise<User>,audit:Audit){
 if(!enabled(e,u))throw new RuleError('Real campaign management disabled for this email.',403)
 const cid=customerId(body?.customerId),id=body?.validationId
 if(typeof id!=='string'||!(/^[a-f0-9-]{36}$/.test(id))||body.confirm!=='APPLY_REAL_EDITS')throw new RuleError('Validate and explicitly confirm real edits')
 const valid=await job(e,u,cid,id)
 if(!valid)throw new RuleError('Validation not found for this identity/account',404)
 if(valid.status!=='VALIDATED')return {job:toJob(valid)}
 if(valid.expires_at<Date.now())throw new RuleError('Validation expired. Validate again.',409)
 const p=await prepare(e,u,body)
 if(p.hash!==valid.plan_hash)throw new RuleError('Campaign settings changed after validation. Refresh and review again.',409)
 await checkClaims(e,p)
 const actor=await reauth()
 if(!enabled(e,actor)||!(await connection(e,u.id)).connected)throw new RuleError('Management permission changed',403)
 try{
  await e.DB.batch([
   e.DB.prepare("UPDATE ads_manage_jobs SET status=CASE WHEN status='VALIDATED' AND expires_at>=? THEN 'APPLYING' ELSE 'INVALID' END WHERE id=? AND user_id=? AND email=? AND customer_id=?").bind(Date.now(),id,u.id,u.email,cid),
   e.DB.prepare('INSERT INTO ads_manage_claims VALUES '+p.input.ids.map(()=>'(?,?,?)').join(',')).bind(...p.input.ids.flatMap(x=>[cid,x,id])),
   audit('Google Ads edit: started',id,{customerId:cid,rows:p.plan.rows})
  ])
 }catch{throw new RuleError('Update already submitted, expired or locked. Check edit history.',409)}
 let status:ManageJob['status']='UNKNOWN',error=''
 try{
  // Recheck access and actual config after acquiring campaign locks.
  try{const latest=await reauth();if(!enabled(e,latest)||!(await connection(e,u.id)).connected)throw Error('Access revoked')}catch{throw new PublishApiError('Access revoked before sending edits.',true)}
  let fresh:Awaited<ReturnType<typeof prepare>>
  try{fresh=await prepare(e,u,body)}catch{throw new PublishApiError('Could not reread campaign settings before update.',true)}
  if(fresh.hash!==valid.plan_hash)throw new PublishApiError('Campaign settings changed before update. Validate again.',true)
  const response=await fresh.client.editCampaigns(fresh.a,fresh.plan.operations,false)
  // A successful response must contain exactly the resources we requested.
  const receipts=response?.mutateOperationResponses
  if(!Array.isArray(receipts)||receipts.length!==fresh.plan.operations.length||receipts.some((r:any,i:number)=>{const op=fresh.plan.operations[i],kind=Object.keys(op)[0] as keyof typeof op;return r?.[kind.replace('Operation','Result')]?.resourceName!==op[kind]?.update.resourceName}))throw new PublishApiError('Incomplete edit receipt. Verify Google Ads.',false)
  status='APPLIED'
 }catch(err){error=String((err as Error).message).slice(0,4000);status=err instanceof PublishApiError&&err.definitive?'REJECTED':'UNKNOWN';if(status==='UNKNOWN')error+='\nDo not retry. Reconcile against Google Ads.'}
 const updates=[e.DB.prepare('UPDATE ads_manage_jobs SET status=?,error=? WHERE id=?').bind(status,error,id),audit('Google Ads edit: '+status,id,{customerId:cid,rows:p.plan.rows,error:error.slice(0,1000)})]
 if(status==='APPLIED'||status==='REJECTED')updates.push(e.DB.prepare('DELETE FROM ads_manage_claims WHERE job_id=?').bind(id))
 try{await e.DB.batch(updates)}catch{throw new RuleError('Edit result may have been applied; receipt could not be saved. Check Google Ads and edit history. Do not retry.',503)}
 return {job:toJob((await job(e,u,cid,id))!)}
}
