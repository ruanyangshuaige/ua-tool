import type {AdsEnv} from './ads'
import {AdsReader,accessToken,connection} from './ads'
import type {State,User} from '../src/model'
import {RuleError} from '../src/sync-model'
import {catalogState,authorizeLive,LIVE_CACHE_MS} from '../src/live-model'
type Row={revision:number;checked_at:number;data:string}
export type LiveSnapshot={state:State;revision:number;userId:string;warnings:string[];checkedAt:number}
const max=1_500_000
const read=(env:AdsEnv,u:User,id:string)=>env.DB.prepare('SELECT revision,checked_at,data FROM live_builder WHERE user_id=? AND email=? AND customer_id=?').bind(u.id,u.email,id).first<Row>()
const checked=(u:User,s:State):State=>({...s,users:[u],audit:[]})
const size=(s:State)=>{const v=JSON.stringify({...s,audit:[],users:[]});if(new TextEncoder().encode(v).length>max)throw new RuleError('Private live workspace exceeds 1.5 MB. Remove unused creative thumbnails or drafts.',413);return v}
export async function liveBuilder(env:AdsEnv,u:User,shared:State,body:any,reauth:()=>Promise<User>,audit:(action:string,count:number)=>D1PreparedStatement):Promise<{snapshot:LiveSnapshot;action:string;count:number}>{
 const id=body?.customerId
 if(typeof id!=='string'||!/^\d{10}$/.test(id))throw new RuleError('Invalid customer ID')
 if(!(await connection(env,u.id)).connected)throw new RuleError('Connect Google Ads again.',409)
 const row=await read(env,u,id)
 const saving=body.changes!==undefined
 if(saving&&(!row||body.revision!==row.revision))throw new RuleError('Private workspace changed in another tab. Refresh and retry.',409)
 let s:State|undefined=row?checked(u,JSON.parse(row.data)):undefined
 let checkedAt=row?.checked_at||0,warnings:string[]=[]
 const force=!saving||!s||Date.now()-checkedAt>LIVE_CACHE_MS||(Array.isArray(body.changes)&&body.changes.some((c:any)=>c?.kind==='campaigns'))
 if(force){
  const reader=new AdsReader(await accessToken(env,u.id),env.GOOGLE_ADS_DEVELOPER_TOKEN)
  const catalog=await reader.conversions(id,true)
  s=catalogState(catalog,u,shared,s);warnings=catalog.warnings;checkedAt=Date.now()
 }
 if(!s)throw new RuleError('Open live account first',409)
 let count=0
 if(saving){
  const admin=shared.users.find(x=>x.active&&x.role==='Admin')
  if(!admin)throw new RuleError('Workspace has no active admin.',503)
  const result=authorizeLive(s,u,body.changes,admin);s=result.next;count=result.changes.length
 }
 await reauth()
 if(!(await connection(env,u.id)).connected)throw new RuleError('Google Ads disconnected. Reconnect.',409)
 const data=size(s),rev=(row?.revision??-1)+1
 const action=saving?'Update private live campaign plan (simulation)':'Open private live campaign builder'
 // A revision mismatch violates the CHECK constraint, rolling back the audit and write together.
 const write=row?env.DB.prepare('UPDATE live_builder SET revision=CASE WHEN revision=? THEN ? ELSE -1 END,checked_at=?,data=? WHERE user_id=? AND email=? AND customer_id=?').bind(row.revision,rev,checkedAt,data,u.id,u.email,id):env.DB.prepare('INSERT INTO live_builder VALUES (?,?,?,?,?,?)').bind(u.id,u.email,id,rev,checkedAt,data)
 try{const [r]=await env.DB.batch([write,audit(action,count)]);if(!r.meta.changes)throw new RuleError('Private workspace unavailable. Refresh.',409)}
 catch(e){const latest=await read(env,u,id);if(latest?.revision!==row?.revision)throw new RuleError('Private workspace changed in another tab. Refresh and retry.',409);throw e}
 return {snapshot:{state:s,revision:rev,userId:u.id,checkedAt,warnings},action,count}
}
