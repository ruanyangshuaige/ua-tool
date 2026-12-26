import type {Operation,OperationLabel} from './publish-plan.ts'
import type {ExistingCampaign} from '../src/publish-types.ts'
import {gaqlString} from './publish-plan.ts'
import {RuleError} from '../src/sync-model.ts'
export const ADS_SCOPE='https://www.googleapis.com/auth/adwords'
export interface AdsEnv {DB:D1Database;GOOGLE_ADS_ENABLED?:string;ADS_TOKEN_KEY?:string;GOOGLE_CLIENT_ID?:string;GOOGLE_CLIENT_SECRET?:string;GOOGLE_ADS_DEVELOPER_TOKEN?:string}
export type Grant={access:string;refresh?:string;expires:number}
export type TokenResponse={access_token?:string;refresh_token?:string;expires_in?:number;scope?:string;id_token?:string}
type Identity={user_id:string;email:string;subject:string}
type Credential=Identity&{encrypted:string}
export const configured=(e:AdsEnv)=>e.GOOGLE_ADS_ENABLED==='true'&&/^[a-fA-F0-9]{64}$/.test(e.ADS_TOKEN_KEY||'')&&!!e.GOOGLE_CLIENT_ID&&!!e.GOOGLE_CLIENT_SECRET
export const hasScope=(scope?:string)=>typeof scope==='string'&&scope.split(/\s+/).includes(ADS_SCOPE)
const enc=new TextEncoder()
const key=async(hex:string)=>crypto.subtle.importKey('raw',Uint8Array.from(hex.match(/../g)!,v=>parseInt(v,16)),{name:'AES-GCM'},false,['encrypt','decrypt'])
const aad=(i:Identity)=>enc.encode(JSON.stringify([i.user_id,i.email,i.subject]))
const b64=(x:Uint8Array)=>btoa(String.fromCharCode(...x))
const un64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export async function seal(hex:string,i:Identity,g:Grant){const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(i)},await key(hex),enc.encode(JSON.stringify(g)))))}
export async function unseal(hex:string,i:Identity,s:string):Promise<Grant>{const [iv,data]=s.split('.');return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(iv),additionalData:aad(i)},await key(hex),un64(data))))}
const credential=(e:AdsEnv,id:string)=>e.DB.prepare('SELECT a.* FROM ads_credentials a JOIN google_identities g ON a.user_id=g.user_id AND a.email=g.email AND a.subject=g.subject WHERE a.user_id=?').bind(id).first<Credential>()
const erase=(e:AdsEnv,id:string)=>e.DB.prepare('DELETE FROM ads_credentials WHERE user_id=?').bind(id).run()
export async function saveGrant(e:AdsEnv,i:Identity,t:TokenResponse){
 if(!configured(e)||!hasScope(t.scope)||!t.access_token)return false
 const old=await credential(e,i.user_id);let refresh=t.refresh_token
 if(!refresh&&old&&old.email===i.email&&old.subject===i.subject){try{refresh=(await unseal(e.ADS_TOKEN_KEY!,i,old.encrypted)).refresh}catch{}}
 const g={access:t.access_token,refresh,expires:Date.now()+Math.max(0,Number(t.expires_in)||0)*1000}
 await e.DB.prepare('INSERT INTO ads_credentials VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,subject=excluded.subject,encrypted=excluded.encrypted').bind(i.user_id,i.email,i.subject,await seal(e.ADS_TOKEN_KEY!,i,g)).run()
 return true
}
export async function connection(e:AdsEnv,id:string){if(!configured(e))return {configured:false,connected:false};const row=await credential(e,id);if(!row)return {configured:true,connected:false};try{const g=await unseal(e.ADS_TOKEN_KEY!,row,row.encrypted);return {configured:true,connected:!!g.refresh||g.expires>Date.now()+60000}}catch{return {configured:true,connected:false}}}
export async function disconnect(e:AdsEnv,id:string){await erase(e,id)}
export async function accessToken(e:AdsEnv,id:string):Promise<string>{
 if(!configured(e))throw new RuleError('Google Ads API is not configured. Contact your admin.',503)
 const row=await credential(e,id);if(!row)throw new RuleError('Connect Google Ads with your own Google account.',409)
 let g:Grant;try{g=await unseal(e.ADS_TOKEN_KEY!,row,row.encrypted)}catch{throw new RuleError('Google Ads connection needs reconnection.',409)}
 if(g.expires>Date.now()+60000)return g.access
 if(!g.refresh)throw new RuleError('Google Ads permission expired. Reconnect Google Ads.',409)
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:e.GOOGLE_CLIENT_ID!,client_secret:e.GOOGLE_CLIENT_SECRET!,grant_type:'refresh_token',refresh_token:g.refresh})})
 const t=await r.json<TokenResponse&{error?:string}>()
 if(!r.ok||!t.access_token||t.scope&&!hasScope(t.scope)){if(t.error==='invalid_grant'||t.scope&&!hasScope(t.scope)){await e.DB.prepare('DELETE FROM ads_credentials WHERE user_id=? AND encrypted=?').bind(id,row.encrypted).run();throw new RuleError('Google Ads permission expired or was revoked. Reconnect.',409)}throw new RuleError('Google Ads authorization temporarily unavailable.',502)}
 const next={access:t.access_token,refresh:t.refresh_token||g.refresh,expires:Date.now()+Number(t.expires_in||0)*1000}
 const result=await e.DB.prepare('UPDATE ads_credentials SET encrypted=? WHERE user_id=? AND encrypted=?').bind(await seal(e.ADS_TOKEN_KEY!,row,next),id,row.encrypted).run()
 if(!result.meta.changes)throw new RuleError('Google Ads connection changed. Sync again.',409)
 return next.access
}
import type {Account,Conversion} from '../src/ads-types.ts'
type SearchResult={results?:any[];nextPageToken?:string}
const idOk=(id:unknown):id is string=>typeof id==='string'&&/^\d{10}$/.test(id)
const base='https://googleads.googleapis.com/v26'
const CUSTOMER='SELECT customer.id, customer.descriptive_name, customer.manager, customer.currency_code, customer.time_zone, customer.status FROM customer LIMIT 1'
const CLIENTS='SELECT customer_client.id, customer_client.descriptive_name, customer_client.manager, customer_client.currency_code, customer_client.time_zone, customer_client.status, customer_client.level FROM customer_client'
const CONVERSIONS='SELECT conversion_action.resource_name, conversion_action.id, conversion_action.name, conversion_action.status, conversion_action.type, conversion_action.category, conversion_action.app_id, conversion_action.firebase_settings.event_name, conversion_action.google_analytics_4_settings.event_name, conversion_action.primary_for_goal, conversion_action.counting_type, conversion_action.value_settings.default_value, conversion_action.value_settings.always_use_default_value, conversion_action.owner_customer FROM conversion_action'
function account(c:any,via=''):Account|null {const id=String(c?.id||'');return idOk(id)?{id,name:c.descriptiveName||id,manager:c.manager===true,currency:c.currencyCode||'',timeZone:c.timeZone||'',status:c.status||'UNKNOWN',via}:null}
export class AdsReader{
 private calls=0
 constructor(privateToken:string,developerToken?:string,transport:typeof fetch=(input,init)=>fetch(input,init)){this.token=privateToken;this.developerToken=developerToken;this.transport=transport}
 private token:string;private developerToken?:string;private transport:typeof fetch
 private async request(path:string,body?:object,via?:string):Promise<any>{
  if(++this.calls>38)throw new RuleError('Sync request limit reached; results may be incomplete.',429)
  const headers:Record<string,string>={Authorization:'Bearer '+this.token}
  if(this.developerToken)headers['developer-token']=this.developerToken
  if(via)headers['login-customer-id']=via
  if(body)headers['Content-Type']='application/json'
  let r:Response;try{r=await this.transport(base+path,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})})}catch{throw new RuleError('Google Ads could not be reached. Retry later.',502)}
  if(!r.ok){if(r.status===401)throw new RuleError('Google Ads authorization expired. Reconnect.',409);if(r.status===403)throw new RuleError('Google Ads denied access. Check account sharing, API project access and OAuth consent.',403);if(r.status===429)throw new RuleError('Google Ads API quota reached. Retry later.',429);throw new RuleError('Google Ads API request failed (HTTP '+r.status+'). Check API access and version.',502)}
  return r.json()
 }
 private async search(id:string,query:string,via='',pages=2):Promise<{rows:any[];truncated:boolean}>{
  if(!idOk(id)||via&&!idOk(via))throw new RuleError('Invalid customer ID')
  let next='',rows:any[]=[]
  for(let p=0;p<pages;p++){const r:SearchResult=await this.request('/customers/'+id+'/googleAds:search',{query,...(next?{pageToken:next}:{})},via);rows.push(...(r.results||[]));next=r.nextPageToken||'';if(!next)break}
  return {rows,truncated:!!next}
 }
 async accounts(){
  const response=await this.request('/customers:listAccessibleCustomers')
  const direct:string[]=[...new Set<string>((response.resourceNames||[]).map((s:string)=>s.split('/')[1]).filter(idOk))]
  const found=new Map<string,Account>();const warnings:string[]=[]
  if(direct.length>20)warnings.push('Only the first 20 directly shared accounts were checked in this sync.')
  const roots:Account[]=[]
  for(const id of direct.slice(0,20)){try{const r=await this.search(id,CUSTOMER,'',1);const a=account(r.rows[0]?.customer);if(a){found.set(a.id,a);if(a.manager)roots.push(a)}else warnings.push('Account '+id+' returned no details.')}catch{warnings.push('Account '+id+' could not be read. Check access.')}}
  if(roots.length>6)warnings.push('Only the first 6 manager hierarchies were checked.')
  for(const root of roots.slice(0,6)){try{const r=await this.search(root.id,CLIENTS,root.id,2);for(const row of r.rows){const a=account(row.customerClient,root.id);if(a&&!found.has(a.id))found.set(a.id,a)}if(r.truncated)warnings.push('Manager '+root.id+' has more accounts than this sync can display.')}catch{warnings.push('Manager '+root.id+' hierarchy could not be read.')}}
  return {accounts:[...found.values()].sort((a,b)=>Number(a.manager)-Number(b.manager)||a.name.localeCompare(b.name)),warnings}
 }
 async verifiedAccount(id:string):Promise<{accounts:Account[];warnings:string[]}>{
  const r=await this.request('/customers:listAccessibleCustomers')
  const direct:string[]=[...new Set<string>((r.resourceNames||[]).map((s:string)=>s.split('/')[1]).filter(idOk))]
  if(direct.includes(id)){const details=await this.search(id,CUSTOMER,'',1);const a=account(details.rows[0]?.customer);return {accounts:a?.id===id?[a]:[],warnings:[]}}
  // Verify a specific child through an authorized direct root rather than re-reading the whole MCC tree.
  for(const root of direct.slice(0,20)){
   try{const result=await this.search(root,CLIENTS+' WHERE customer_client.id = '+id+' AND customer_client.level > 0 LIMIT 1',root,1)
    const a=account(result.rows[0]?.customerClient,root);if(a?.id===id)return {accounts:[a],warnings:[]}
   }catch{/* access to this direct root may not include a hierarchy */}
  }
  return {accounts:[],warnings:[]}
 }
 async conversions(id:string,includeApps=false){
  if(!idOk(id))throw new RuleError('Invalid customer ID')
  const {accounts,warnings}=includeApps?await this.verifiedAccount(id):await this.accounts()
  const a=accounts.find(x=>x.id===id)
  if(!a)throw new RuleError('This Google Ads account could not be verified for your signed-in email.',403)
  const r=await this.search(id,CONVERSIONS,a.via,3)
  const conversions:Conversion[]=r.rows.flatMap(row=>{const c=row.conversionAction;if(!c?.id)return [];return [{id:String(c.id),name:c.name||String(c.id),status:c.status||'UNKNOWN',type:c.type||'UNKNOWN',category:c.category||'UNKNOWN',appId:c.appId||'',event:c.firebaseSettings?.eventName||c.googleAnalytics4Settings?.eventName||'',primary:c.primaryForGoal===true,counting:c.countingType||'',defaultValue:typeof c.valueSettings?.defaultValue==='number'?c.valueSettings.defaultValue:null,alwaysDefault:typeof c.valueSettings?.alwaysUseDefaultValue==='boolean'?c.valueSettings.alwaysUseDefaultValue:null,owner:c.ownerCustomer||'',resourceName:c.resourceName||''}]})
  const appIds:string[]=[]
  if(includeApps){
   try{const apps=await this.search(id,"SELECT campaign.app_campaign_setting.app_id, campaign.app_campaign_setting.app_store FROM campaign WHERE campaign.app_campaign_setting.app_store = GOOGLE_APP_STORE",a.via,1)
    for(const row of apps.rows){const p=row.campaign?.appCampaignSetting;if(p?.appStore==='GOOGLE_APP_STORE'&&typeof p.appId==='string')appIds.push(p.appId)}
    if(apps.truncated)warnings.push('Existing app campaign results are partial.')
   }catch{warnings.push('Could not list existing app campaigns; apps are discovered from conversion actions only.')}
  }
  return {accountId:id,account:a,appIds:[...new Set(appIds)],conversions,warnings:[...warnings,...(r.truncated?['More conversions exist than this sync can display.']:[])]}
 }
 async resolveTargets(a:Account,geo:string[],lang:string[]){
  const locations:Record<string,string>={},languages:Record<string,string>={}
  if(geo.length){const result=await this.search(a.id,"SELECT geo_target_constant.country_code, geo_target_constant.resource_name, geo_target_constant.target_type, geo_target_constant.status FROM geo_target_constant WHERE geo_target_constant.target_type = 'Country' AND geo_target_constant.status = ENABLED AND geo_target_constant.country_code IN ("+geo.map(gaqlString).join(',')+")",a.via,1)
   for(const x of result.rows){const g=x.geoTargetConstant;if(g?.status==='ENABLED'&&g.targetType==='Country'&&geo.includes(g.countryCode)){if(locations[g.countryCode]&&locations[g.countryCode]!==g.resourceName)throw new RuleError('Ambiguous country: '+g.countryCode);locations[g.countryCode]=g.resourceName}}
   for(const code of geo)if(!locations[code])throw new RuleError('Unsupported GEO: '+code+'. Fix the market before validation.')
  }
  if(lang.length){const result=await this.search(a.id,'SELECT language_constant.name, language_constant.code, language_constant.resource_name FROM language_constant',a.via,1)
   for(const name of lang){const matches=result.rows.map(x=>x.languageConstant).filter(x=>x&&(String(x.name).toLowerCase()===name.toLowerCase()||String(x.code).toLowerCase()===name.toLowerCase()));if(matches.length!==1)throw new RuleError('Unknown or ambiguous language: '+name);languages[name]=matches[0].resourceName}
  }
  return {geo:locations,lang:languages}
 }
 async appCampaigns(a:Account,campaignId?:string):Promise<ExistingCampaign[]>{
  if(campaignId&&!/^\d{1,20}$/.test(campaignId))throw new RuleError('Invalid campaign ID')
  const query="SELECT campaign.id, campaign.name, campaign.status, campaign.app_campaign_setting.app_id, campaign.app_campaign_setting.app_store FROM campaign WHERE campaign.advertising_channel_sub_type = APP_CAMPAIGN AND campaign.app_campaign_setting.app_store = GOOGLE_APP_STORE AND campaign.status IN (PAUSED, ENABLED)"+(campaignId?' AND campaign.id = '+campaignId:' LIMIT 500')
  const result=await this.search(a.id,query,a.via,1)
  return result.rows.flatMap(x=>{const c=x.campaign;if(!c||!/^\d{1,20}$/.test(String(c.id))||!['PAUSED','ENABLED'].includes(c.status)||c.appCampaignSetting?.appStore!=='GOOGLE_APP_STORE'||!c.appCampaignSetting?.appId)return [];return [{id:String(c.id),name:String(c.name),status:c.status,app:c.appCampaignSetting.appId}]})
 }
 async checkNames(a:Account,names:string[],campaignId?:string){
  if(!names.length)return
  if(campaignId&&!/^\d{1,20}$/.test(campaignId))throw new RuleError('Invalid campaign ID')
  const query=campaignId?"SELECT ad_group.name FROM ad_group WHERE campaign.id = "+campaignId+" AND ad_group.status != REMOVED AND ad_group.name IN ("+names.map(gaqlString).join(',')+")":"SELECT campaign.name FROM campaign WHERE campaign.status != REMOVED AND campaign.name IN ("+names.map(gaqlString).join(',')+")"
  const result=await this.search(a.id,query,a.via,1)
  const duplicates=result.rows.map(x=>x.campaign?.name||x.adGroup?.name).filter(Boolean)
  if(duplicates.length||result.truncated)throw new RuleError('Name already exists in Google Ads: '+duplicates.join(', ').slice(0,1000)+'. Rename the draft or check Job history.',409)
 }
 // This method is used only by the authenticated publish service. No arbitrary proxy or update/remove operations.
 async publish(a:Account,operations:Operation[],validateOnly:boolean,labels:OperationLabel[]=[]){
  const allowed=new Set(['assetOperation','campaignBudgetOperation','campaignOperation','campaignCriterionOperation','adGroupOperation','adGroupAdOperation'])
  if(!idOk(a.id)||a.manager||a.status!=='ENABLED'||a.via&&!idOk(a.via)||!operations.length||operations.length>400)throw new RuleError('Invalid verified publish account or operation count')
  for(const op of operations){const keys=Object.keys(op);if(keys.length!==1||!allowed.has(keys[0])||Object.keys(op[keys[0]]).join(',')!=='create')throw new RuleError('Only supported create operations are allowed');if(['campaignOperation','adGroupOperation'].includes(keys[0])&&op[keys[0]].create.status!=='PAUSED')throw new RuleError('Safety check: new campaign/ad group must be PAUSED')}
  const headers:Record<string,string>={Authorization:'Bearer '+this.token,'Content-Type':'application/json'}
  if(this.developerToken)headers['developer-token']=this.developerToken
  if(a.via)headers['login-customer-id']=a.via
  let r:Response
  try{r=await this.transport(base+'/customers/'+a.id+'/googleAds:mutate',{method:'POST',headers,body:JSON.stringify({mutateOperations:operations,validateOnly,partialFailure:false,responseContentType:'RESOURCE_NAME_ONLY'})})}catch{throw new PublishApiError('Network error. '+(validateOnly?'Validation was not completed.':'Creation result is unknown. Check Job history and Google Ads; do not retry.'),false)}
  let data:any;try{data=await r.json()}catch{throw new PublishApiError('Google Ads returned an unreadable response (HTTP '+r.status+').',false)}
  if(!r.ok||data?.error||data?.partialFailureError){
   const details=(data?.error?.details||[]).flatMap((x:any)=>Array.isArray(x?.errors)?x.errors:[])
   const errors=details.slice(0,15).map((e:any)=>{const index=e.location?.fieldPathElements?.find((f:any)=>f.fieldName==='mutate_operations'||f.fieldName==='mutateOperations')?.index;const label=Number.isInteger(index)?labels[index]:undefined;const path=(e.location?.fieldPathElements||[]).map((f:any)=>String(f.fieldName)+(f.index!==undefined?'['+f.index+']':'')).join('.');return (label?label.name+' ['+label.kind+'] · ':'')+(path?path+': ':'')+String(e.message||'Google Ads rejected operation').slice(0,250)+' '+Object.values(e.errorCode||{}).join(',')})
   // Structured Google rejection of an atomic request is definitive; network/5xx/malformed outcome is not.
   const definitive=[400,401,403,404,409,429].includes(r.status)&&!!data?.error&&typeof data.error.message==='string'
   const reqId=r.headers.get('request-id')||''
   throw new PublishApiError((errors.join('\n')||String(data?.error?.message||'Google Ads request failed (HTTP '+r.status+')')).slice(0,4000)+(reqId?'\nRequest ID: '+reqId:''),definitive)
  }
  if(!data||typeof data!=='object'||Array.isArray(data))throw new PublishApiError('Invalid Google Ads response.',false)
  return data
 }

}

export class PublishApiError extends Error{definitive:boolean;constructor(message:string,definitive:boolean){super(message);this.definitive=definitive}}
