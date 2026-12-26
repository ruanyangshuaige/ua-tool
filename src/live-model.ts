import {appSuggestion} from './live-preferences.ts'
import type {Account as AdsAccount,Conversion as AdsConversion} from './ads-types.ts'
import type {State,User,Application,Conversion,Campaign} from './model.ts'
import {emptyState,authorizeChanges,RuleError,type Change} from './sync-model.ts'
export type Catalog={account:AdsAccount;appIds:string[];conversions:AdsConversion[];warnings:string[]}
export const LIVE_CACHE_MS=5*60*1000
export const liveAccountId=(id:string)=>'ads:'+id
export const appId=(pkg:string)=>'adsapp:'+pkg
const android=(pkg:string)=>typeof pkg==='string'&&pkg.length<=170&&/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(pkg)
export const aliasValid=(a:Application)=>/^APP[0-9]+$/i.test(a.code)&&a.name.trim().length>0&&a.name.length<=80&&a.name!==a.packageName
const eligibleInstall=(c:AdsConversion)=>c.status==='ENABLED'&&c.type==='GOOGLE_PLAY_DOWNLOAD'
const eligibleRevenue=(c:AdsConversion)=>c.status==='ENABLED'&&c.primary&&c.event.trim().toLowerCase()==='ad_impression'&&c.alwaysDefault===false&&(/FIREBASE_ANDROID|GOOGLE_ANALYTICS_4_CUSTOM/.test(c.type))
export function catalogState(cat:Catalog,user:User,shared:State,prior?:State):State{
 if(cat.account.manager||cat.account.status!=='ENABLED')throw new RuleError('Choose an enabled advertiser account, not an MCC or disabled account.',400)
 const account=liveAccountId(cat.account.id)
 const packages=new Set([...cat.appIds,...cat.conversions.filter(c=>c.type==='GOOGLE_PLAY_DOWNLOAD'||c.type.startsWith('FIREBASE_ANDROID')||c.type.startsWith('GOOGLE_ANALYTICS_4')).map(c=>c.appId)].filter(android))
 const apps:Application[]=[...packages].sort().map(pkg=>{const old=prior?.apps.find(a=>a.packageName===pkg)||shared.apps.find(a=>a.packageName===pkg);return {id:appId(pkg),packageName:pkg,code:old?.code||'',name:old?.name||pkg,available:true,...appSuggestion(cat.account.name,cat.conversions.find(c=>c.appId===pkg&&eligibleInstall(c))?.name||'',pkg,packages.size===1)}})
 // Retain previously used app aliases only as unavailable references, never select them for a new plan.
 for(const old of prior?.apps||[])if(!packages.has(old.packageName)&&[...prior!.draft,...prior!.campaigns,...prior!.templates.flatMap(t=>t.campaigns)].some(c=>c.app===old.id))apps.push({...old,available:false})
 const conversions:Conversion[]=[]
 for(const c of cat.conversions){
  if(!packages.has(c.appId)||(!eligibleInstall(c)&&!eligibleRevenue(c)))continue
  const id='adsconv:'+(c.owner||'unknown')+':'+c.id
  if(conversions.some(x=>x.id===id))continue
  conversions.push({id,account,app:appId(c.appId),name:c.name,source:eligibleInstall(c)?'Google Play':'Firebase / GA4',event:eligibleInstall(c)?'install':c.event,optimization:c.primary?'Primary':'Secondary',value:eligibleInstall(c)?'None':'Dynamic',fallback:String(c.defaultValue??0),count:c.counting,window:'',resourceName:c.resourceName||'',liveStatus:c.status})
 }
 const base=prior||{...emptyState(),markets:shared.markets,creatives:shared.creatives,languages:shared.languages}
 return {...base,users:[user],audit:[],accounts:[{id:account,name:cat.account.name,currency:cat.account.currency,timezone:cat.account.timeZone,users:'',sharedEmails:user.email,customerId:cat.account.id.replace(/^(\d{3})(\d{3})(\d{4})$/,'$1-$2-$3')}],apps,conversions}
}
const kinds=new Set(['apps','markets','creatives','languages','draft','campaigns','templates','jobs'])
export function authorizeLive(s:State,user:User,changes:unknown,admin:User):{next:State;changes:Change[]}{
 if(!Array.isArray(changes)||!changes.length||changes.some(c=>!c||!kinds.has(c.kind)))throw new RuleError('Live account and conversion catalog is read-only.',403)
 const aliases=new Map(s.apps.map(a=>[a.id,a]))
 for(const c of changes){
  if(c.kind==='apps'){const old=s.apps.find(x=>x.id===c.id),v=c.value
   if(!old||!old.available||!v||typeof v.name!=='string'||typeof v.code!=='string'||v.packageName!==old.packageName||v.id!==old.id||!aliasValid(v))throw new RuleError('Only an existing verified app naming alias may be edited.',403)
   c.value={...old,code:v.code.toUpperCase(),name:v.name.trim()};aliases.set(old.id,c.value)
  }
 }
 for(const c of changes){
  if(c.kind==='draft'||c.kind==='campaigns'||c.kind==='templates'){
   const rows:Campaign[]=c.value===null?[]:c.kind==='templates'?c.value?.campaigns||[]:[c.value]
   for(const row of rows){
    const app=aliases.get(row?.app)
    if(!app||app.available===false||!aliasValid(app)||row.account!==s.accounts[0]?.id)throw new RuleError('Select a verified account/app and set the naming alias.',403)
    // Incomplete draft is allowed, but any nonempty conversion reference must come from this verified app.
    const conv=s.conversions.filter(x=>x.app===row.app&&x.account===row.account)
    if(row.installConversion&&!conv.some(x=>x.id===row.installConversion&&x.source==='Google Play'))throw new RuleError('Install conversion is no longer verified for this app.')
    if(!Array.isArray(row.inAppConversions)||row.inAppConversions.some(id=>!conv.some(x=>x.id===id&&x.source==='Firebase / GA4')))throw new RuleError('In-app conversion is no longer verified for this app.')
   }
  }
 }
 // Reuse all existing shape/size/creative/campaign validation, including job authority.
 // A UA's private workspace is not an admin directory; the actual admin satisfies the shared invariant.
 const result=authorizeChanges({...s,users:user.role==='Admin'?[user]:[user,admin]},user,changes)
 return {changes:result.changes,next:{...result.next,users:[user],audit:[]}}
}
