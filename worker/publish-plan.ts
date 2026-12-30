import {appImageCheck,encodedImageDimensions} from '../src/image-spec.ts'
import {creativeMatchesPackage,uniqueCampaignNames,campaignName,validateCampaigns,validateCreative,lines,textLines,youtubeId,type State,type Campaign,type Creative} from '../src/model.ts'
import {RuleError} from '../src/sync-model.ts'
import {PUBLISH_IMAGE_LIMIT,type PublishInput,type PublishSummary,type PublishReceipt,type ExistingCampaign} from '../src/publish-types.ts'
export type Operation=Record<string,{create:Record<string,unknown>}>
export type OperationLabel={kind:string;name:string}
const fail=(message:string):never=>{throw new RuleError(message,400)}
export const digest=async(v:string|Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof v==='string'?new TextEncoder().encode(v):v as Uint8Array<ArrayBuffer>))).map(x=>x.toString(16).padStart(2,'0')).join('')
export const codes=(v:string)=>[...new Set(lines(v).map(x=>x.toUpperCase()==='UK'?'GB':x.toUpperCase()))].map(x=>{if(!/^[A-Z]{2}$/.test(x))fail('Use ISO two-letter country codes: '+x);return x})
export const micros=(v:string)=>{if(!/^\d+(\.\d{1,6})?$/.test(v))fail('Budget/CPI must be a positive amount with up to 6 decimals');const n=Math.round(Number(v)*1e6);if(!Number.isSafeInteger(n)||n<=0)fail('Invalid budget/CPI amount');return String(n)}
const safeName=(s:string)=>{if(!s.trim()||s.length>255||/[\u0000-\u001f\u007f'"\\]/.test(s))fail('Invalid name (quotes, backslash or control characters are not supported for real creation): '+s.slice(0,80));return s.trim()}
export const gaqlString=(s:string)=>"'"+safeName(s)+"'"
export function selectRows(s:State,input:PublishInput,taken:string[]=[]){
 if(input.mode.kind!=='campaigns')return []
 const ids=input.mode.draftIds
 if(!Array.isArray(ids)||!ids.length||ids.length>15||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=='string'))fail('Select 1–15 distinct saved draft campaigns per batch')
 const rows=ids.map(id=>s.draft.find(c=>c.id===id))
 if(rows.some(c=>!c))fail('A draft was changed or removed. Save and validate again.')
 const selected=uniqueCampaignNames(rows as Campaign[],s,taken)
 if(selected.reduce((n,c)=>n+c.groups.length,0)>50)fail('Select at most 50 ad groups per batch')
 // Simulation records are not real campaigns. Actual duplicate checks use Google Ads and persistent claims.
 const errors=validateCampaigns(selected,{...s,campaigns:[]})
 if(Object.keys(errors).length)fail(selected.flatMap(c=>(errors[c.id]||[]).map(e=>campaignName(c,s)+': '+e)).join('\n').slice(0,4000))
 return selected
}
export function requiredTargets(s:State,rows:Campaign[]){
 const geo=new Set<string>(),lang=new Set<string>()
 for(const c of rows){const market=s.markets.find(m=>m.id===c.market)!;const inc=codes(market.include),exc=codes(market.exclude)
 if(market.worldwide&&inc.length)fail('Worldwide market must have no inclusion countries: '+market.name)
 if(!market.worldwide&&!inc.length)fail('Market needs at least one included country')
 if(inc.some(x=>exc.includes(x)))fail('Same country included and excluded: '+market.name)
 for(const x of [...inc,...exc])geo.add(x)
 if(c.language!=='All languages')lang.add(c.language)
 }
 return {geo:[...geo].sort(),lang:[...lang].sort()}
}
export async function makePlan(s:State,input:PublishInput,targets:{geo:Record<string,string>;lang:Record<string,string>},existing?:ExistingCampaign,taken:string[]=[]){
 const id=input.customerId,root='customers/'+id
 if(s.accounts[0]?.id!=='ads:'+id)fail('Verified account mismatch')
 const rows=selectRows(s,input,taken)
 const operations:Operation[]=[],labels:OperationLabel[]=[],claims:string[]=[],summary:PublishSummary={campaigns:[],operations:0,account:s.accounts[0].name,customerId:id}
 let temp=0,totalBytes=0
 const next=(kind:string)=>root+'/'+kind+'/-'+(++temp)
 const op=(kind:string,create:Record<string,unknown>,name:string)=>{operations.push({[kind+'Operation']:{create}});labels.push({kind,name})}
 const imageRefs=new Map<string,string>(),videoRefs=new Map<string,string>(),usedImages=new Set<string>()
 const groupNames=new Set<string>()
 const creativeFor=(id:string)=>{const c=s.creatives.find(x=>x.id===id);if(!c)throw new RuleError('Creative not found',400);const errs=validateCreative(c);if(errs.length)fail(c.name+': '+errs.join('; '));return c}
 async function assets(c:Creative){
  const images:{asset:string}[]=[],youtubeVideos:{asset:string}[]=[]
  for(const img of c.images){
   if(!/^[a-f0-9]{64}$/.test(img.id))fail('Image metadata is invalid: '+img.name)
   usedImages.add(img.id)
   let ref=imageRefs.get(img.id)
   if(!ref){const data=input.images[img.id];if(typeof data!=='string'||data.length>7_000_000||!/^([A-Za-z0-9+/]+={0,2})$/.test(data))fail('Original image missing: '+img.name+'. Re-upload the original in Creative Library.')
    let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))}catch{throw new RuleError('Invalid image data',400)}
    totalBytes+=bytes.length
    if(bytes.length!==img.size||bytes.length>5*1024*1024||totalBytes>PUBLISH_IMAGE_LIMIT)fail('Original image size mismatch or batch exceeds 8 MiB. Split into smaller batches.')
    if(await digest(bytes)!==img.id)fail('Original image hash mismatch: '+img.name)
    const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255,png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71
    if(!jpeg&&!png)fail('Only original JPEG/PNG images supported')
    const dims=encodedImageDimensions(bytes);const reason=dims?appImageCheck(dims.width,dims.height).error:'Cannot read original PNG/JPEG dimensions';if(reason)fail(c.name+' / '+img.name+': '+reason+'. Replace the image in Creative Library.')
    ref=next('assets');op('asset',{resourceName:ref,name:'UA Image '+img.id.slice(0,32),type:'IMAGE',imageAsset:{data}},img.name);imageRefs.set(img.id,ref)
   }images.push({asset:ref})
  }
  for(const url of lines(c.videos)){const video=youtubeId(url)!;let ref=videoRefs.get(video);if(!ref){ref=next('assets');op('asset',{resourceName:ref,name:'UA YouTube '+video,type:'YOUTUBE_VIDEO',youtubeVideoAsset:{youtubeVideoId:video}},'YouTube '+video);videoRefs.set(video,ref)}youtubeVideos.push({asset:ref})}
  return {headlines:textLines(c.headlines).map(text=>({text})),descriptions:textLines(c.descriptions).map(text=>({text})),images,youtubeVideos}
 }
 async function addGroup(parent:string,g:{name:string;creativeId:string},campaign:PublishSummary['campaigns'][number]){
  const name=safeName(g.name),unique=parent+'|'+name.toLowerCase();if(groupNames.has(unique))fail('Duplicate ad group name: '+name);groupNames.add(unique)
  const c=creativeFor(g.creativeId);if(!creativeMatchesPackage(c,campaign.app))fail('Creative belongs to a different app: '+c.name);const appAd=await assets(c),ref=next('adGroups')
  op('adGroup',{resourceName:ref,name,campaign:parent,status:'PAUSED'},name)
  // App campaign ads cannot be paused independently. Both parent layers are forced PAUSED for new campaigns; existing parent requires new group PAUSED.
  op('adGroupAd',{adGroup:ref,status:'ENABLED',ad:{appAd}},name+' · app ad')
  campaign.groups.push({name,creative:c.name,headlines:appAd.headlines.length,descriptions:appAd.descriptions.length,images:appAd.images.length,videos:appAd.youtubeVideos.length})
 }
 if(input.mode.kind==='campaigns'){
  for(const c of rows){
   if(c.account!=='ads:'+id)fail('All drafts must belong to verified account')
   const name=safeName(campaignName(c,s)),app=s.apps.find(a=>a.id===c.app)!,m=s.markets.find(m=>m.id===c.market)!
   const include=codes(m.include),exclude=codes(m.exclude),language=c.language
   const budget=next('campaignBudgets'),campaign=next('campaigns')
   const target=c.targetEnabled
   let goal:string,bid:Record<string,unknown>
   if(c.type==='CPI'){goal=target?'OPTIMIZE_INSTALLS_TARGET_INSTALL_COST':'OPTIMIZE_INSTALLS_WITHOUT_TARGET_INSTALL_COST';bid=target?{targetCpa:{targetCpaMicros:micros(c.bid)}}:{maximizeConversions:{}}}
   else if(c.type==='Roas'){const roas=Number(c.bid)/100;if(target&&(!Number.isFinite(roas)||roas<0.01||roas>1000))fail('Target ROAS must be 1–100000 percent');goal=target?'OPTIMIZE_RETURN_ON_ADVERTISING_SPEND':'OPTIMIZE_TOTAL_VALUE_WITHOUT_TARGET_ROAS';bid=target?{targetRoas:{targetRoas:roas}}:{maximizeConversionValue:{}}}
   else throw new RuleError('Unsupported strategy',400)
   const conversionActions=[c.installConversion,...c.inAppConversions].map(conv=>{const action=s.conversions.find(x=>x.id===conv&&x.account===c.account&&x.app===c.app);if(!action?.resourceName||!/^customers\/\d{10}\/conversionActions\/\d+$/.test(action.resourceName))fail('Conversion resource no longer verified');return action!.resourceName!})
   if(!/^\d{4}-\d{2}-\d{2}$/.test(c.start)||c.end&&!/^\d{4}-\d{2}-\d{2}$/.test(c.end))fail('Invalid start/end date')
   if(!['Presence or interest','Presence'].includes(c.locationOption))fail('Invalid location option')
   op('campaignBudget',{resourceName:budget,name:name+' · Budget',amountMicros:micros(c.budget),explicitlyShared:false,deliveryMethod:'STANDARD'},name+' · Budget')
   op('campaign',{resourceName:campaign,name,status:'PAUSED',advertisingChannelType:'MULTI_CHANNEL',advertisingChannelSubType:'APP_CAMPAIGN',campaignBudget:budget,appCampaignSetting:{appStore:'GOOGLE_APP_STORE',appId:app.packageName,biddingStrategyGoalType:goal},...bid,selectiveOptimization:{conversionActions},containsEuPoliticalAdvertising:'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING',startDateTime:c.start+' 00:00:00',...(c.end?{endDateTime:c.end+' 23:59:59'}:{}),geoTargetTypeSetting:{positiveGeoTargetType:c.locationOption==='Presence'?'PRESENCE':'PRESENCE_OR_INTEREST',negativeGeoTargetType:'PRESENCE'}},name)
   for(const [list,negative] of [[include,false],[exclude,true]] as const)for(const code of list){const ref=targets.geo[code];if(!ref||!/^geoTargetConstants\/\d+$/.test(ref))fail('Unresolved GEO: '+code);op('campaignCriterion',{campaign,negative,location:{geoTargetConstant:ref}},name+' · '+(negative?'exclude ':'')+code)}
   if(language!=='All languages'){const ref=targets.lang[language];if(!ref||!/^languageConstants\/\d+$/.test(ref))fail('Unresolved language: '+language);op('campaignCriterion',{campaign,language:{languageConstant:ref}},name+' · '+language)}
   const entry:PublishSummary['campaigns'][number]={draftId:c.id,name,app:app.packageName,currency:s.accounts[0].currency,budget:c.budget,strategy:c.type,target:target?c.bid+(c.type==='Roas'?'%':''):'No target',include,exclude,language,groups:[],start:c.start,end:c.end,locationOption:c.locationOption,conversions:[c.installConversion,...c.inAppConversions].map(id=>s.conversions.find(x=>x.id===id)?.name||id)};summary.campaigns.push(entry)
   claims.push('campaign:'+name.toLowerCase(),'draft:'+c.id)
   for(const g of c.groups)await addGroup(campaign,g,entry)
  }
 }else{
  if(!existing||existing.id!==input.mode.campaignId||!['PAUSED','ENABLED'].includes(existing.status))fail('Existing Android App campaign could not be verified')
  const gs=input.mode.groups;if(!Array.isArray(gs)||!gs.length||gs.length>30||new Set(gs.map(g=>g.id)).size!==gs.length)fail('Select 1–30 unique new ad groups')
  const entry:PublishSummary['campaigns'][number]={draftId:'',name:existing!.name,app:existing!.app,currency:s.accounts[0].currency,budget:'Unchanged',strategy:'Existing',target:'Unchanged',include:[],exclude:[],language:'Unchanged',groups:[],start:'',end:'',locationOption:'Unchanged',existingId:existing!.id}
  summary.campaigns.push(entry)
  for(const g of gs){if(typeof g.id!=='string'||typeof g.name!=='string'||typeof g.creativeId!=='string')fail('Invalid new ad group');claims.push('group:'+existing!.id+':'+safeName(g.name).toLowerCase());await addGroup(root+'/campaigns/'+existing!.id,g,entry)}
 }
 if(Object.keys(input.images).some(k=>!usedImages.has(k)))fail('Unexpected image payload; reopen validation')
 if(!operations.length||operations.length>400||summary.campaigns.reduce((n,c)=>n+c.groups.length,0)>50)fail('Split into batches of at most 15 campaigns, 50 ad groups, 400 total operations')
 if(new Set(claims).size!==claims.length)fail('Duplicate names or draft IDs in batch')
 summary.operations=operations.length
 if(rows.length)summary.reusableDrafts=structuredClone(rows)
 // Create every media asset before any campaign/ad operation refers to it. Keep labels aligned with results.
 const ordered=operations.map((operation,i)=>({operation,label:labels[i]})).sort((a,b)=>Number(!a.operation.assetOperation)-Number(!b.operation.assetOperation))
 return {operations:ordered.map(x=>x.operation),labels:ordered.map(x=>x.label),summary,claims,draftIds:rows.map(c=>c.id)}
}
export function receipts(result:any,labels:OperationLabel[]):PublishReceipt[]{
 const entries=result?.mutateOperationResponses
 if(!Array.isArray(entries)||entries.length!==labels.length)throw Error('Google Ads returned incomplete operation results')
 return labels.map((l,i)=>{const resourceName=entries[i]?.[l.kind+'Result']?.resourceName;if(typeof resourceName!=='string'||!resourceName.startsWith('customers/'))throw Error('Google Ads returned an incomplete resource receipt');return {...l,resourceName}})
}
