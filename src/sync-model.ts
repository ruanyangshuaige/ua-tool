import type {State,User} from './model.ts'
import {accessibleAccounts,validateCampaigns,validateCreative,validEmail,normalizeEmail,emailList} from './model.ts'
export const collections=['accounts','apps','markets','creatives','conversions','users','campaigns','draft','templates','jobs','languages'] as const
export type Kind=typeof collections[number]
export type Change={kind:Kind;id:string;value:unknown|null}
export type Snapshot={state:State;revision:number;userId:string}
export const idOf=(k:Kind,v:any):string=>k==='languages'?v:v.id
export const emptyState=():State=>({accounts:[],apps:[],markets:[],creatives:[],conversions:[],users:[],campaigns:[],draft:[],templates:[],audit:[],jobs:[],languages:[]})
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
export function diff(before:State,after:State):Change[]{
 return collections.flatMap(kind=>{const a=new Map((before[kind] as any[]).map(v=>[idOf(kind,v),v])),b=new Map((after[kind] as any[]).map(v=>[idOf(kind,v),v]));return [...new Set([...a.keys(),...b.keys()])].filter(id=>!equal(a.get(id),b.get(id))).map(id=>({kind,id,value:b.get(id)??null}))})
}
export function applyChanges(s:State,changes:Change[]):State{
 const out={...s}
 for(const {kind,id,value} of changes){const a=(out[kind] as any[]).slice(),i=a.findIndex(v=>idOf(kind,v)===id);if(value===null){if(i>=0)a.splice(i,1)}else if(i>=0)a[i]=value;else a.push(value);(out as any)[kind]=a}
 return out
}
export function visibleState(s:State,user:User):State{
 const ids=new Set(accessibleAccounts(s,user.email).map(a=>a.id)),admin=user.role==='Admin'
 const has=(a:{account:string})=>ids.has(a.account)
 return {...s,accounts:admin?s.accounts:s.accounts.filter(a=>ids.has(a.id)).map(a=>({...a,sharedEmails:user.email,users:''})),users:admin?s.users:[user],campaigns:s.campaigns.filter(has),draft:s.draft.filter(has),conversions:s.conversions.filter(has),templates:s.templates.filter(t=>t.campaigns.every(has)),jobs:admin?s.jobs:s.jobs.filter(j=>j.user===user.email),audit:admin?s.audit:s.audit.filter(a=>a.user===user.email)}
}
export class RuleError extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status}}
const assert=(ok:unknown,why:string,status=400)=>{if(!ok)throw new RuleError(why,status)}
const accountKinds=['campaigns','draft','conversions']
const needed:Record<Exclude<Kind,'languages'>,string[]>={accounts:['name','currency','timezone','customerId','sharedEmails'],apps:['code','name','packageName'],markets:['name','include','exclude'],creatives:['name','headlines','descriptions','videos'],conversions:['account','app','name','source','event','optimization','value','fallback','count','window'],users:['name','email','role','theme'],campaigns:['account','app','market','type','bid','budget','date','language','installConversion','nameOverride','status','start','end','locationOption'],draft:['account','app','market','type','bid','budget','date','language','installConversion','nameOverride','status','start','end','locationOption'],templates:['name'],jobs:['date','user','kind','status']}
function validCampaign(c:any){
 return c&&typeof c==='object'&&typeof c.id==='string'&&needed.campaigns.every(k=>typeof c[k]==='string')&&['CPI','Roas'].includes(c.type)&&typeof c.targetEnabled==='boolean'&&Array.isArray(c.inAppConversions)&&c.inAppConversions.every((v:unknown)=>typeof v==='string')&&Array.isArray(c.groups)&&c.groups.length<=100&&c.groups.every((g:any)=>g&&['id','name','creativeId','status'].every(k=>typeof g[k]==='string'))
}
export function authorizeChanges(s:State,user:User,input:unknown):{changes:Change[];next:State}{
 assert(Array.isArray(input)&&input.length>0&&input.length<=250,'Invalid or oversized update')
 const changes=structuredClone(input) as Change[], ids=new Set(accessibleAccounts(s,user.email).map(a=>a.id)),seen=new Set<string>()
 for(const c of changes){
  assert(c&&collections.includes(c.kind)&&typeof c.id==='string'&&c.id.length>0&&c.id.length<=220&&('value'in c),'Invalid change')
  assert(!seen.has(c.kind+':'+c.id),'Duplicate change');seen.add(c.kind+':'+c.id)
  const old=(s[c.kind] as any[]).find(v=>idOf(c.kind,v)===c.id),v:any=c.value
  if(v===null)assert(old,'Resource no longer exists',409)
  else if(c.kind==='languages')assert(typeof v==='string'&&v===c.id&&v.length<=100,'Invalid language')
  else{
   assert(v&&typeof v==='object'&&!Array.isArray(v)&&v.id===c.id&&needed[c.kind].every(k=>typeof v[k]==='string'),'Invalid resource')
   assert(new TextEncoder().encode(JSON.stringify(v)).length<=750_000,'Resource too large (750 KB maximum)')
  }
  if(c.kind==='accounts'||c.kind==='users'){
   if(c.kind==='users'&&c.id===user.id){
    assert(v!==null&&old&&['id','email','role','active'].every(k=>v[k]===old[k]),'Cannot remove, disable or change your own identity/role',403)
    if(user.role!=='Admin')assert(Object.keys(v).every(k=>k==='theme'||equal(v[k],old[k])),'Only your own theme can be changed',403)
   }else assert(user.role==='Admin','Admin only',403)
   if(v&&c.kind==='users'){v.email=normalizeEmail(v.email);assert(validEmail(v.email)&&['Admin','UA'].includes(v.role)&&typeof v.active==='boolean'&&['light','dark','system'].includes(v.theme),'Invalid user')}
   if(v&&c.kind==='accounts'){assert(/^\d{3}-\d{3}-\d{4}$/.test(v.customerId)&&/^[A-Z]{3}$/.test(v.currency)&&emailList(v.sharedEmails).every(validEmail),'Invalid account or email grants');v.sharedEmails=emailList(v.sharedEmails).join(', ');v.users=''}
  }
  if(accountKinds.includes(c.kind)){
   assert((!old||ids.has(old.account))&&(!v||ids.has(v.account)),'Account not shared with your email',403)
   if(v&&(c.kind==='campaigns'||c.kind==='draft'))assert(validCampaign(v),'Invalid campaign shape')
  }
  if(c.kind==='templates'){
   assert(!old||old.campaigns.every((x:any)=>ids.has(x.account)),'Template not accessible',403)
   if(v)assert(Array.isArray(v.campaigns)&&v.campaigns.every((x:any)=>validCampaign(x)&&ids.has(x.account)),'Template references unshared account',403)
  }
  if(c.kind==='jobs'){
   assert(!old&&v&&Array.isArray(v.items)&&v.items.length<=250&&['Create campaigns','Create ad groups'].includes(v.kind),'Jobs are append only',403)
   assert(changes.some(x=>x.kind==='campaigns'&&x.value!==null),'Job requires campaign update');v.user=user.email;v.date=new Date().toISOString();v.status='Completed'
  }
  if(v&&c.kind==='creatives'){
   assert(v.appPackage===undefined||typeof v.appPackage==='string'&&v.appPackage.length<=170&&(v.appPackage===''||/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/.test(v.appPackage)),'Invalid creative app package')
   assert(Array.isArray(v.images)&&v.images.length<=20&&v.images.every((i:any)=>i&&typeof i.id==='string'&&typeof i.name==='string'&&typeof i.preview==='string'&&i.preview.startsWith('data:image/jpeg;base64,')&&i.preview.length<100_000&&Number.isFinite(i.width)&&Number.isFinite(i.height)&&Number.isFinite(i.size)),'Invalid image thumbnail')
  }
  if(v&&c.kind==='markets')assert(typeof v.worldwide==='boolean','Invalid market')
 }
 const next=applyChanges(s,changes)
 assert(new Set(next.users.map(u=>normalizeEmail(u.email))).size===next.users.length,'Email already registered')
 assert(next.users.some(u=>u.active&&u.role==='Admin'),'At least one active admin required')
 assert(new Set(next.accounts.map(a=>a.customerId)).size===next.accounts.length,'Customer ID already exists')
 const all=[...next.campaigns,...next.draft,...next.templates.flatMap(t=>t.campaigns)]
 for(const c of all){assert(next.accounts.some(a=>a.id===c.account)&&next.apps.some(a=>a.id===c.app)&&next.markets.some(a=>a.id===c.market),'Remove campaign references first');assert(c.groups.every(g=>next.creatives.some(cr=>cr.id===g.creativeId)||!g.creativeId&&next.draft.some(d=>d===c)),'Creative is in use or missing')}
 for(const c of next.conversions)assert(next.accounts.some(a=>a.id===c.account)&&next.apps.some(a=>a.id===c.app),'Conversion account or app missing')
 for(const c of changes.filter(x=>x.kind==='conversions'&&x.value===null))assert(!all.some(x=>x.installConversion===c.id||x.inAppConversions.includes(c.id)),'Conversion is in use')
 const managed=changes.filter(c=>c.kind==='campaigns'&&c.value).map(c=>c.value as State['campaigns'][number])
 if(managed.length){const e=validateCampaigns(managed,{...next,campaigns:next.campaigns.filter(c=>!managed.some(m=>m.id===c.id))});assert(!Object.keys(e).length,'Campaign validation failed: '+Object.values(e).flat().join('; '))}
 for(const c of changes.filter(c=>c.kind==='creatives'&&c.value))assert(!validateCreative(c.value as State['creatives'][number]).length,'Invalid creative text/video limits')
 return {changes,next}
}
