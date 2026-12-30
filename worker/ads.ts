import {reportWindows,type AlertDataset,type DailyMetric,type AlertSettings} from '../src/alerts-model.ts'
import type {ManagedCampaign,ReportRange} from '../src/manage-model.ts'
import type {EditOperation} from './manage-plan.ts'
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
 // Admin-only Google Ads access roster. This is a read, never an invitation or permission change.
 async directAccessEmails(a:Account):Promise<string[]>{
  const r=await this.search(a.id,'SELECT customer_user_access.email_address, customer_user_access.access_role FROM customer_user_access LIMIT 101',a.via,1)
  return r.rows.flatMap(row=>{const x=row.customerUserAccess;return typeof x?.emailAddress==='string'&&['ADMIN','STANDARD','READ_ONLY'].includes(x.accessRole)?[x.emailAddress.toLowerCase()]:[]})
 }
 // Lightweight secondary identity check: direct shares first, then a small bounded MCC search.
 // The caller has already verified that the selected advertiser account is enabled.
 async sharedAccess(id:string,rootLimit=2):Promise<'verified'|'not_found'|'unknown'>{
  if(!idOk(id))return 'unknown'
  const response=await this.request('/customers:listAccessibleCustomers')
  if(!Array.isArray(response.resourceNames)&&response.resourceNames!==undefined)return 'unknown'
  const direct:string[]=[...new Set<string>((response.resourceNames||[]).map((v:string)=>v.split('/')[1]).filter(idOk))]
  if(direct.includes(id))return 'verified'
  let partial=direct.length>rootLimit
  for(const root of direct.slice(0,rootLimit)){
   try{const result=await this.search(root,CLIENTS+' WHERE customer_client.id = '+id+' AND customer_client.level > 0 LIMIT 1',root,1)
    const a=account(result.rows[0]?.customerClient,root);if(a?.id===id&&!a.manager&&a.status==='ENABLED')return 'verified'
    if(result.truncated)partial=true
   }catch{partial=true}
  }
  return partial?'unknown':'not_found'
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
 async campaignNames(a:Account):Promise<string[]>{
  const result=await this.search(a.id,"SELECT campaign.name FROM campaign WHERE campaign.status != REMOVED",a.via,3)
  if(result.truncated)throw new RuleError('Campaign name lookup incomplete. Please contact the administrator.',409)
  return result.rows.map(x=>x.campaign?.name).filter(Boolean)
 }
 async checkNames(a:Account,names:string[],campaignId?:string){
  if(!names.length)return
  if(campaignId&&!/^\d{1,20}$/.test(campaignId))throw new RuleError('Invalid campaign ID')
  const query=campaignId?"SELECT ad_group.name FROM ad_group WHERE campaign.id = "+campaignId+" AND ad_group.status != REMOVED AND ad_group.name IN ("+names.map(gaqlString).join(',')+")":"SELECT campaign.name FROM campaign WHERE campaign.status != REMOVED AND campaign.name IN ("+names.map(gaqlString).join(',')+")"
  const result=await this.search(a.id,query,a.via,1)
  const duplicates=result.rows.map(x=>x.campaign?.name||x.adGroup?.name).filter(Boolean)
  if(duplicates.length||result.truncated)throw new RuleError('Name already exists in Google Ads: '+duplicates.join(', ').slice(0,1000)+'. Rename the draft or check Job history.',409)
 }
 async manageCampaigns(a:Account,ids?:string[],alertScope?:{app:string}):Promise<{campaigns:ManagedCampaign[];warnings:string[]}>{
  if(ids?.some(id=>!/^\d{1,20}$/.test(id)))throw new RuleError('Invalid campaign ID')
  const where=" WHERE campaign.advertising_channel_sub_type = APP_CAMPAIGN AND campaign.app_campaign_setting.app_store = GOOGLE_APP_STORE AND campaign.status IN (ENABLED, PAUSED, REMOVED)"+(alertScope?" AND campaign.status = ENABLED"+(alertScope.app?" AND campaign.app_campaign_setting.app_id = "+gaqlString(alertScope.app):""):"")+(ids?.length?' AND campaign.id IN ('+ids.join(',')+')':'')
  const config=await this.search(a.id,"SELECT campaign.id, campaign.name, campaign.status, campaign.app_campaign_setting.app_id, campaign.app_campaign_setting.bidding_strategy_goal_type, campaign.geo_target_type_setting.positive_geo_target_type, campaign.bidding_strategy_type, campaign.bidding_strategy, campaign.target_cpa.target_cpa_micros, campaign.target_roas.target_roas, campaign.maximize_conversions.target_cpa_micros, campaign.maximize_conversion_value.target_roas, campaign.campaign_budget, campaign_budget.amount_micros, campaign_budget.explicitly_shared, campaign_budget.period FROM campaign"+where+(alertScope?" LIMIT 101":""),a.via,alertScope?1:2)
  const number=(x:any)=>x===undefined||x===null||x===''||!Number.isFinite(Number(x))?null:Number(x)
  const campaigns:ManagedCampaign[]=config.rows.flatMap(row=>{
   const c=row.campaign,b=row.campaignBudget;if(!c||!/^\d{1,20}$/.test(String(c.id))||!c.appCampaignSetting?.appId)return []
   const goal=c.appCampaignSetting.biddingStrategyGoalType||'',strategy=goal.includes('OPTIMIZE_INSTALLS')?'CPI':goal==='OPTIMIZE_RETURN_ON_ADVERTISING_SPEND'||goal==='OPTIMIZE_TOTAL_VALUE_WITHOUT_TARGET_ROAS'?'ROAS':'Other'
   let bid:number|null=null,bidField=''
   if(strategy==='CPI'&&c.biddingStrategyType==='TARGET_CPA'){bid=number(c.targetCpa?.targetCpaMicros);bidField='target_cpa.target_cpa_micros'}
   if(strategy==='CPI'&&c.biddingStrategyType==='MAXIMIZE_CONVERSIONS'){bid=number(c.maximizeConversions?.targetCpaMicros);bidField='maximize_conversions.target_cpa_micros'}
   if(strategy==='ROAS'&&c.biddingStrategyType==='TARGET_ROAS'){bid=number(c.targetRoas?.targetRoas);bidField='target_roas.target_roas'}
   if(strategy==='ROAS'&&c.biddingStrategyType==='MAXIMIZE_CONVERSION_VALUE'){bid=number(c.maximizeConversionValue?.targetRoas);bidField='maximize_conversion_value.target_roas'}
   if(bid!==null&&bid>0)bid=strategy==='CPI'?bid/1e6:Math.round(bid*1e8)/1e6;else {bid=null;bidField=''}
   const budget=number(b?.amountMicros)
   return [{id:String(c.id),name:String(c.name||c.id),app:c.appCampaignSetting.appId,status:c.status||'UNKNOWN',strategy,goal,biddingType:c.biddingStrategyType||'',portfolio:!!c.biddingStrategy,bid,bidField,budget:budget===null?null:budget/1e6,budgetResource:c.campaignBudget||'',budgetShared:b?.explicitlyShared!==false,budgetPeriod:b?.period||'',geo:[],excludedGeo:[],geoKnown:false,languages:[],languageKnown:false,locationOption:c.geoTargetTypeSetting?.positiveGeoTargetType==='PRESENCE'?'Presence':c.geoTargetTypeSetting?.positiveGeoTargetType==='PRESENCE_OR_INTEREST'?'Presence or interest':undefined,cost:null,installs:null,value:null}]
  })
  // REST may omit default false. Verify non-shared budgets explicitly when the flag is missing.
  const unspecified=[...new Set(config.rows.filter(r=>r.campaignBudget&&r.campaignBudget.explicitlyShared===undefined).map(r=>String(r.campaign?.campaignBudget||'')).filter(ref=>new RegExp('^customers/'+a.id+'/campaignBudgets/\\d+$').test(ref)))]
  if(unspecified.length&&unspecified.length<=300){
   try{const checked=await this.search(a.id,"SELECT campaign_budget.resource_name FROM campaign_budget WHERE campaign_budget.explicitly_shared = FALSE AND campaign_budget.resource_name IN ("+unspecified.map(gaqlString).join(',')+")",a.via,1);const safe=new Set(checked.rows.map(r=>r.campaignBudget?.resourceName));for(const c of campaigns)if(unspecified.includes(c.budgetResource)&&safe.has(c.budgetResource))c.budgetShared=false}catch{/* fail closed: budget remains unverified */}
  }
  return {campaigns,warnings:config.truncated?['Campaign configuration is partial; sync a smaller scope.']:[]}
 }
 async alertMetrics(a:Account,s:AlertSettings,now:number):Promise<AlertDataset>{
  // Dedicated read-only reports. Do not call manageReport (GEO/group queries are unnecessary).
  if(!a.timeZone||!a.currency||!/^\w{3}$/.test(a.currency))throw new RuleError('Account currency/time zone unavailable')
  const w=reportWindows(now,a.timeZone,s.lagHours),config=await this.manageCampaigns(a,undefined,{app:s.app})
  const campaigns=config.campaigns.filter(c=>c.status==='ENABLED'&&(!s.app||c.app===s.app))
  if(config.warnings.length||campaigns.length>100)throw new RuleError('Monitoring limit: choose an app with at most 100 enabled campaigns',409)
  const daily:AlertDataset['daily']=Object.create(null),hourly:AlertDataset['hourly']=Object.create(null),warnings:string[]=[]
  const data:AlertDataset={campaigns,currency:a.currency,timeZone:a.timeZone,today:w.today,day:w.day,cutoff:w.cutoff,daily,hourly,warnings}
  if(!campaigns.length)return data
  const ids=new Set(campaigns.map(c=>c.id)),where=" WHERE campaign.advertising_channel_sub_type = APP_CAMPAIGN AND campaign.app_campaign_setting.app_store = GOOGLE_APP_STORE AND campaign.status = ENABLED AND campaign.id IN ("+campaigns.map(c=>c.id).join(',')+")"
  const metric=(v:any)=>{const n=Number(v??0);if(!Number.isFinite(n)||n<0)throw Error('Invalid metric');return n}
  const read=(r:any):DailyMetric=>({cost:metric(r.metrics?.costMicros)/1e6,value:metric(r.metrics?.conversionsValue),conversions:metric(r.metrics?.conversions),installs:null})
  if(s.highCpi.enabled||s.drop.enabled||s.scale.enabled||s.noResults.enabled||s.lowRoas.enabled||s.underPacing.enabled){
   try{
    const q=await this.search(a.id,"SELECT campaign.id, segments.date, metrics.cost_micros, metrics.conversions_value, metrics.conversions FROM campaign"+where+" AND segments.date BETWEEN '"+w.start+"' AND '"+w.day+"' LIMIT 801",a.via,1)
    if(q.truncated||q.rows.length>800)throw Error('Partial daily data')
    for(const r of q.rows){const id=String(r.campaign?.id),date=r.segments?.date;if(!ids.has(id)||typeof date!=='string'||date<w.start||date>w.day)throw Error('Unexpected daily report');const days=daily[id]||=(Object.create(null));if(days[date])throw Error('Duplicate daily metric');days[date]=read(r)}
   }catch{for(const id of Object.keys(daily))delete daily[id];warnings.push('Daily metrics unavailable/partial: daily rules skipped.')}
   if((s.highCpi.enabled||s.drop.enabled||s.noResults.enabled)&&campaigns.some(c=>c.strategy==='CPI')&&Object.keys(daily).length){
    try{
     const r=await this.search(a.id,"SELECT campaign.id, segments.date, metrics.biddable_app_install_conversions FROM campaign"+where+" AND segments.date BETWEEN '"+w.start+"' AND '"+w.day+"' LIMIT 801",a.via,1)
     if(r.truncated||r.rows.length>800)throw Error('Partial installs')
     const counts=new Map<string,number>()
     for(const row of r.rows){const id=String(row.campaign?.id),date=row.segments?.date,k=id+'|'+date;if(!ids.has(id)||typeof date!=='string'||date<w.start||date>w.day||counts.has(k))throw Error('Unexpected install report');counts.set(k,metric(row.metrics?.biddableAppInstallConversions))}
     for(const [id,days] of Object.entries(daily))for(const [date,m] of Object.entries(days))m.installs=counts.get(id+'|'+date)??0
    }catch{warnings.push('Install metrics unavailable/partial: CPI and install volume rules skipped.')}
   }
  }
  if((s.spike.enabled||s.noRevenue.enabled)&&w.cutoff>0){
   try{
    const r=await this.search(a.id,"SELECT campaign.id, segments.date, segments.hour, metrics.cost_micros, metrics.conversions_value FROM campaign"+where+" AND segments.date IN ('"+w.today+"','"+w.previous+"') AND segments.hour < "+w.cutoff+" LIMIT 4401",a.via,1)
    if(r.truncated||r.rows.length>4400)throw Error('Partial hourly report')
    const seen=new Set<string>(),zero=():DailyMetric=>({cost:0,value:0,conversions:0,installs:null})
    for(const row of r.rows){const id=String(row.campaign?.id),date=row.segments?.date,hour=Number(row.segments?.hour??0),k=id+'|'+date+'|'+hour;if(!ids.has(id)||![w.today,w.previous].includes(date)||!Number.isInteger(hour)||hour<0||hour>=w.cutoff||seen.has(k))throw Error('Unexpected hourly report');seen.add(k)
     const h=hourly[id]||={current:zero(),baseline:zero()},m=date===w.today?h.current:h.baseline,v=read(row);m.cost+=v.cost;m.value+=v.value
    }
   }catch{for(const id of Object.keys(hourly))delete hourly[id];warnings.push('Hourly cost/value unavailable/partial: spend spike and no value rules skipped.')}
  }
  return data
 }
 async manageReport(a:Account,range:ReportRange){
  const result=await this.manageCampaigns(a),campaigns=result.campaigns,warnings=result.warnings
  const date=range.period==='CUSTOM'?"segments.date BETWEEN '"+range.start+"' AND '"+range.end+"'":"segments.date DURING "+range.period
  const where=" WHERE campaign.advertising_channel_sub_type = APP_CAMPAIGN AND campaign.app_campaign_setting.app_store = GOOGLE_APP_STORE AND campaign.status IN (ENABLED, PAUSED, REMOVED) AND "+date
  try{
   const r=await this.search(a.id,"SELECT campaign.id, metrics.cost_micros, metrics.conversions_value FROM campaign"+where,a.via,2)
   for(const x of campaigns){const m=r.rows.find(z=>String(z.campaign?.id)===x.id)?.metrics;if(m){x.cost=Number(m.costMicros||0)/1e6;x.value=Number(m.conversionsValue||0)}else if(!r.truncated){x.cost=0;x.value=0}}
   if(r.truncated)warnings.push('Cost/value results partial; missing rows are unavailable.')
  }catch{warnings.push('Cost and conversion value unavailable. Configuration can still be managed.')}
  try{
   const r=await this.search(a.id,"SELECT campaign.id, metrics.biddable_app_install_conversions FROM campaign"+where,a.via,2)
   for(const x of campaigns){const m=r.rows.find(z=>String(z.campaign?.id)===x.id)?.metrics;if(m)x.installs=Number(m.biddableAppInstallConversions||0);else if(!r.truncated)x.installs=0}
   if(r.truncated)warnings.push('Install results partial.')
  }catch{warnings.push('Install metric unavailable; CPI will not be estimated.')}
  try{
   const r=await this.search(a.id,"SELECT campaign.id, campaign_criterion.type, campaign_criterion.negative, campaign_criterion.location.geo_target_constant, campaign_criterion.language.language_constant FROM campaign_criterion WHERE campaign.advertising_channel_sub_type = APP_CAMPAIGN AND campaign_criterion.status != REMOVED AND campaign_criterion.type IN (LOCATION, LANGUAGE)",a.via,2)
   const locs=[...new Set<string>(r.rows.map(z=>String(z.campaignCriterion?.location?.geoTargetConstant||'')).filter(x=>/^geoTargetConstants\/\d+$/.test(x)))]
   const langs=[...new Set<string>(r.rows.map(z=>String(z.campaignCriterion?.language?.languageConstant||'')).filter(x=>/^languageConstants\/\d+$/.test(x)))]
   const locations=new Map<string,string>(),languageNames=new Map<string,string>()
   if(locs.length&&locs.length<=300){const g=await this.search(a.id,"SELECT geo_target_constant.resource_name, geo_target_constant.country_code, geo_target_constant.target_type, geo_target_constant.name FROM geo_target_constant WHERE geo_target_constant.resource_name IN ("+locs.map(gaqlString).join(',')+")",a.via,1);for(const z of g.rows){const v=z.geoTargetConstant;if(v)locations.set(v.resourceName,v.targetType==='Country'?v.countryCode:v.name+' ('+v.countryCode+')')}}
   if(langs.length&&langs.length<=300){const l=await this.search(a.id,"SELECT language_constant.resource_name, language_constant.name FROM language_constant WHERE language_constant.resource_name IN ("+langs.map(gaqlString).join(',')+")",a.via,1);for(const z of l.rows)if(z.languageConstant)languageNames.set(z.languageConstant.resourceName,z.languageConstant.name)}
   for(const c of campaigns){const cr=r.rows.filter(z=>String(z.campaign?.id)===c.id).map(z=>z.campaignCriterion),loc=cr.filter(z=>z?.type==='LOCATION'),lan=cr.filter(z=>z?.type==='LANGUAGE');c.geoKnown=!r.truncated&&loc.every(z=>locations.has(z.location?.geoTargetConstant));c.languageKnown=!r.truncated&&lan.every(z=>languageNames.has(z.language?.languageConstant));c.geo=loc.filter(z=>!z.negative).map(z=>locations.get(z.location?.geoTargetConstant)||'Unresolved');c.excludedGeo=loc.filter(z=>z.negative).map(z=>locations.get(z.location?.geoTargetConstant)||'Unresolved');c.languages=lan.map(z=>languageNames.get(z.language?.languageConstant)||'Unresolved')}
   if(r.truncated)warnings.push('Targeting results partial.')
  }catch{warnings.push('GEO/language details unavailable.')}
  return result
 }
 async manageGroups(a:Account,id:string){
  if(!/^\d{1,20}$/.test(id))throw new RuleError('Invalid campaign ID')
  const parent=(await this.manageCampaigns(a,[id])).campaigns.find(c=>c.id===id)
  if(!parent)throw new RuleError('Campaign not found',404)
  const r=await this.search(a.id,"SELECT ad_group.id, ad_group.name, ad_group.status FROM ad_group WHERE campaign.id = "+id+" AND ad_group.status != REMOVED",a.via,1)
  return {groups:r.rows.flatMap(z=>z.adGroup?[{id:String(z.adGroup.id),name:String(z.adGroup.name),status:String(z.adGroup.status)}]:[]),partial:r.truncated}
 }
 async editCampaigns(a:Account,operations:EditOperation[],validateOnly:boolean){
  if(!idOk(a.id)||a.manager||a.status!=='ENABLED'||operations.length<1||operations.length>40)throw new RuleError('Invalid edit operation batch')
  for(const op of operations){const keys=Object.keys(op),kind=keys[0],v=op[kind as keyof EditOperation];if(keys.length!==1||!v||!['campaignOperation','campaignBudgetOperation'].includes(kind)||Object.keys(v).sort().join(',')!=='update,updateMask')throw new RuleError('Only campaign and budget updates allowed')
   const resource=kind==='campaignOperation'?'campaigns':'campaignBudgets'
   if(!new RegExp('^customers/'+a.id+'/'+resource+'/\\d+$').test(String(v.update.resourceName)))throw new RuleError('Invalid update resource')
   const masks=v.updateMask.split(','),allowed=kind==='campaignBudgetOperation'?['amount_micros']:['status','target_cpa.target_cpa_micros','target_roas.target_roas','maximize_conversions.target_cpa_micros','maximize_conversion_value.target_roas']
   if(masks.some(x=>!allowed.includes(x))||v.update.status!==undefined&&!['PAUSED','ENABLED'].includes(String(v.update.status)))throw new RuleError('Unsupported update mask')
   const fields=masks.map(x=>x.split('.')[0].replace(/_([a-z])/g,(_,x)=>x.toUpperCase()))
   if(Object.keys(v.update).some(x=>x!=='resourceName'&&!fields.includes(x)))throw new RuleError('Unsupported update field')
  }
  const wire=operations.map(op=>Object.fromEntries(Object.entries(op).map(([k,v])=>[k,{...v,updateMask:v.updateMask.replace(/_([a-z])/g,(_:string,x:string)=>x.toUpperCase())}])))
  return this.mutate(a,wire,validateOnly,[])
 }
 // This method is used only by the authenticated publish service. No arbitrary proxy or update/remove operations.
 async publish(a:Account,operations:Operation[],validateOnly:boolean,labels:OperationLabel[]=[]){
  const allowed=new Set(['assetOperation','campaignBudgetOperation','campaignOperation','campaignCriterionOperation','adGroupOperation','adGroupAdOperation'])
  if(!idOk(a.id)||a.manager||a.status!=='ENABLED'||a.via&&!idOk(a.via)||!operations.length||operations.length>400)throw new RuleError('Invalid verified publish account or operation count')
  for(const op of operations){const keys=Object.keys(op);if(keys.length!==1||!allowed.has(keys[0])||Object.keys(op[keys[0]]).join(',')!=='create')throw new RuleError('Only supported create operations are allowed');if(['campaignOperation','adGroupOperation'].includes(keys[0])&&op[keys[0]].create.status!=='PAUSED')throw new RuleError('Safety check: new campaign/ad group must be PAUSED')}
  return this.mutate(a,operations,validateOnly,labels)
 }
 private async mutate(a:Account,operations:unknown[],validateOnly:boolean,labels:OperationLabel[]){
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
