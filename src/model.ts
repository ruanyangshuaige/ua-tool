export type Strategy='CPI'|'Roas'
export type Creative={id:string;name:string;appPackage?:string;headlines:string;descriptions:string;videos:string;images:ImageAsset[]}
export type ImageAsset={id:string;name:string;width:number;height:number;size:number;preview:string}
export type Market={id:string;name:string;include:string;exclude:string;worldwide:boolean}
export type Group={id:string;name:string;creativeId:string;status:'Paused'|'Enabled'}
export type Campaign={id:string;account:string;app:string;market:string;type:Strategy;bid:string;budget:string;date:string;language:string;installConversion:string;inAppConversions:string[];targetEnabled:boolean;nameOverride:string;status:'Paused'|'Enabled';groups:Group[];start:string;end:string;locationOption:string}
export type Account={id:string;name:string;currency:string;timezone:string;users:string;sharedEmails?:string;customerId?:string}
export type Application={id:string;code:string;name:string;packageName:string;available?:boolean;displayName?:string;suggestedCode?:string;suggestedName?:string}
export type Conversion={id:string;account:string;app:string;name:string;source:string;event:string;optimization:string;value:string;fallback:string;count:string;window:string;resourceName?:string;liveStatus?:string}
export type User={id:string;name:string;email:string;role:'Admin'|'UA';active:boolean;theme:'light'|'dark'|'system'}
export type Audit={id:string;date:string;user:string;action:string;target:string;before:unknown;after:unknown}
export type Job={id:string;date:string;user:string;kind:string;status:'Completed'|'Failed'|'Processing';items:{name:string;id:string;status:string}[]}
export type Template={id:string;name:string;campaigns:Campaign[]}
export type State={accounts:Account[];apps:Application[];markets:Market[];creatives:Creative[];conversions:Conversion[];users:User[];campaigns:Campaign[];draft:Campaign[];templates:Template[];audit:Audit[];jobs:Job[];languages:string[]}
export const uid=()=>crypto.randomUUID()
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
export const lines=(s:string)=>s.split(/[\n,;]+/).map(v=>v.trim()).filter(Boolean)
export const normalizeEmail=(email:string)=>email.trim().toLowerCase()
export const validEmail=(email:string)=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
export const emailList=(emails:string)=>[...new Set(lines(emails).map(normalizeEmail))]
// Migrate legacy ID assignments once; subsequent email grants do not follow user-ID edits.
export function migrateAccountGrants(s:State):State {
 return {...s,accounts:s.accounts.map((a,i)=>({...a,customerId:a.customerId||'000-000-'+String(i+1).padStart(4,'0'),sharedEmails:a.sharedEmails??s.users.filter(u=>u.role==='Admin'||lines(a.users).includes(u.id)).map(u=>normalizeEmail(u.email)).join(', ')}))}
}
export function findDemoUser(s:State,email:string){return s.users.find(u=>u.active&&normalizeEmail(u.email)===normalizeEmail(email))}
export function accessibleAccounts(s:State,email:string){
 if(!findDemoUser(s,email))return []
 return s.accounts.filter(a=>emailList(a.sharedEmails??'').includes(normalizeEmail(email)))
}
export const textLines=(s:string)=>s.split(/\r?\n/).map(v=>v.trim()).filter(Boolean)
export const token=(s:string)=>s.trim().replace(/\s+/g,'').replace(/_/g,'')
export const youtubeId=(s:string)=>{try{const u=new URL(s); if(!['https:','http:'].includes(u.protocol))return null;const host=u.hostname.toLowerCase().replace(/^www\./,'');let id=host==='youtu.be'?u.pathname.split('/')[1]:['youtube.com','m.youtube.com'].includes(host)?u.searchParams.get('v')||(/^\/(shorts|embed|live)\//.test(u.pathname)?u.pathname.split('/')[2]:null):null;return id&&/^[a-zA-Z0-9_-]{11}$/.test(id)?id:null}catch{return null}}
export function campaignName(c:Campaign,s:Pick<State,'apps'|'markets'>){const a=s.apps.find(x=>x.id===c.app);const m=s.markets.find(x=>x.id===c.market);return c.nameOverride.trim()||[token(a?.code||'APP'),token(a?.name||'App'),token(m?.name||'GEO'),c.type,c.targetEnabled?c.bid.trim():'NoTarget',c.date.split('-').reverse().join('')].join('_')}
export function newGroup(creativeId='creative1',n=1):Group{return {id:uid(),name:'Ad Group '+String(n).padStart(2,'0'),creativeId,status:'Paused'}}
// Reserve explicit names before assigning suffixes so a duplicate A cannot take another row's A (2).
export function uniqueCampaignNames(rows:Campaign[],s:Pick<State,'apps'|'markets'>,taken:Iterable<string>=[]){
 const used=new Set<string>()
 const norm=(name:string)=>name.trim().toLowerCase()
 for(const name of taken)used.add(norm(name))
 const requested=rows.map(c=>campaignName(c,s))
 const reserved=new Set(requested.map(norm))
 const next=new Map<string,number>()
 return rows.map((row,i)=>{
  const name=requested[i]
  if(!used.has(norm(name))){used.add(norm(name));return row}
  const base=name.replace(/ \(([2-9]|[1-9]\d+)\)$/,'')||name
  let n=next.get(norm(base))??2, candidate:string
  do {
   const suffix=' ('+(n++)+')'
   const prefix=base.slice(0,255-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()
   candidate=prefix+suffix
  }while(used.has(norm(candidate))||reserved.has(norm(candidate)))
  next.set(norm(base),n)
  used.add(norm(candidate))
  return {...row,nameOverride:candidate}
 })
}
export function resolveDraftNames(rows:Campaign[],s:State){
 const result=new Map<string,Campaign>()
 for(const account of new Set(rows.map(c=>c.account))){
  const taken=s.campaigns.filter(c=>c.account===account).map(c=>campaignName(c,s))
  for(const c of uniqueCampaignNames(rows.filter(c=>c.account===account),s,taken))result.set(c.id,c)
 }
 return rows.map(c=>result.get(c.id)!)
}
export function newCampaign(overrides:Partial<Campaign>={}):Campaign{return {id:uid(),account:'account1',app:'app76',market:'us',type:'CPI',bid:'0.2',budget:'50',date:today(),language:'English',installConversion:'conv-install',inAppConversions:[],targetEnabled:true,nameOverride:'',status:'Paused',groups:[newGroup()],start:today(),end:'',locationOption:'Presence or interest',...overrides}}
export function cloneCampaign(c:Campaign):Campaign{return {...structuredClone(c),id:uid(),groups:c.groups.map(g=>({...g,id:uid()}))}}
export const creativeMatchesPackage=(c:Creative,pkg:string)=>!c.appPackage||c.appPackage===pkg
export function validateCreative(c:Creative){let e:string[]=[];let h=textLines(c.headlines),d=textLines(c.descriptions),v=lines(c.videos);if(h.length<2||h.length>5||h.some(x=>Array.from(x).length>30))e.push('Use 2–5 headlines, max 30 characters each');if(d.length<1||d.length>5||d.some(x=>Array.from(x).length>90))e.push('Use 1–5 descriptions, max 90 characters each');if(v.length>20||v.some(x=>!youtubeId(x)))e.push('Use up to 20 valid YouTube URLs');if(new Set(v.map(youtubeId)).size!==v.length)e.push('Duplicate YouTube videos');if(c.images.length>20)e.push('Maximum 20 images');return e}
export function validateCampaigns(rows:Campaign[],s:State){const errors:Record<string,string[]>={};const used=new Set(s.campaigns.map(c=>c.account+'|'+campaignName(c,s)));for(const c of rows){const e:string[]=[];const name=campaignName(c,s),key=c.account+'|'+name;if(used.has(key))e.push('Campaign name already exists in this account');used.add(key);if(!s.accounts.some(x=>x.id===c.account)||!s.apps.some(x=>x.id===c.app))e.push('Select account and app');if(c.account.startsWith('ads:')){const a=s.apps.find(x=>x.id===c.app);if(!a||a.available===false||!/^APP[0-9]+$/i.test(a.code)||!a.name.trim()||a.name===a.packageName)e.push('Choose a verified app and set its APP code / short name for naming')}const m=s.markets.find(x=>x.id===c.market);if(!m||(!m.worldwide&&!lines(m.include).length))e.push('Select a valid market');if(c.targetEnabled&&(!Number.isFinite(Number(c.bid))||Number(c.bid)<=0))e.push('Target bid must be positive');if(!Number.isFinite(Number(c.budget))||Number(c.budget)<=0)e.push('Daily budget must be positive');if(!/^\d{4}-\d{2}-\d{2}$/.test(c.date)||!c.language||!c.start||(c.end&&c.end<c.start))e.push('Check language and dates');e.push(...validateBidding(c,s.conversions));if(!c.groups.length||c.groups.length>100)e.push('Use 1–100 ad groups');const names=new Set<string>();for(const g of c.groups){if(!g.name.trim()||names.has(g.name.trim().toLowerCase()))e.push('Ad group names must be unique and non-empty');names.add(g.name.trim().toLowerCase());const a=s.creatives.find(x=>x.id===g.creativeId);if(!a)e.push('Select creative for '+g.name);else {if(!creativeMatchesPackage(a,s.apps.find(x=>x.id===c.app)?.packageName||''))e.push(g.name+': Creative belongs to a different app: '+a.name);e.push(...validateCreative(a).map(v=>g.name+': '+v))}}if(e.length)errors[c.id]=[...new Set(e)]}return errors}
export function matrix(base:Campaign,markets:string[],bids:string[],groups:number){return markets.flatMap(m=>(base.targetEnabled?bids:['']).map(b=>newCampaign({...base,id:uid(),market:m,bid:b,nameOverride:'',groups:Array.from({length:groups},(_,i)=>newGroup(base.groups[0]?.creativeId,i+1))})))}
// IAA demo eligibility: use account + app, not campaign-name matching.
export const isPlayInstall=(c:Conversion)=>c.source==='Google Play'&&c.event.trim().toLowerCase()==='install'
export const isValueAction=(c:Conversion)=>!isPlayInstall(c)&&!['install','first_open'].includes(c.event.trim().toLowerCase())&&['Dynamic','Fixed'].includes(c.value)&&(c.event.trim().toLowerCase()!=='ad_impression'||c.value==='Dynamic')
export const isAdRevenue=(c:Conversion)=>c.source==='Firebase / GA4'&&c.event.trim().toLowerCase()==='ad_impression'&&c.value==='Dynamic'
export const conversionChoices=(conversions:Conversion[],account:string,app:string)=>{
 const scoped=conversions.filter(c=>c.account===account&&c.app===app)
 const order=(a:Conversion,b:Conversion)=>Number(b.optimization==='Primary')-Number(a.optimization==='Primary')||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)
 return {installs:scoped.filter(isPlayInstall).sort(order),actions:scoped.filter(isValueAction).sort((a,b)=>Number(isAdRevenue(b))-Number(isAdRevenue(a))||order(a,b))}
}
export const autoBidding=(conversions:Conversion[],account:string,app:string,type:Strategy)=>{
 const {installs,actions}=conversionChoices(conversions,account,app)
 const revenue=actions.find(isAdRevenue)
 return {installConversion:installs[0]?.id||'',inAppConversions:type==='Roas'&&revenue?[revenue.id]:[]}
}
export function validateBidding(c:Pick<Campaign,'account'|'app'|'type'|'installConversion'|'inAppConversions'>,conversions:Conversion[]){
 const {installs,actions}=conversionChoices(conversions,c.account,c.app)
 const errors:string[]=[]
 if(!installs.some(x=>x.id===c.installConversion))errors.push('Select a Google Play install conversion for this app and account')
 if(c.type==='CPI'&&c.inAppConversions.length)errors.push('CPI / Install volume must not optimize in-app actions')
 if(c.type==='Roas'&&(!c.inAppConversions.length||c.inAppConversions.some(id=>!actions.some(x=>x.id===id))))errors.push('ROAS requires at least one eligible value-based in-app conversion for this app and account')
 if(new Set(c.inAppConversions).size!==c.inAppConversions.length)errors.push('Duplicate in-app conversion actions')
 return errors
}
export const formatMoney=(v:number,currency='USD')=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:2}).format(v)
export const initialState=():State=>{
const apps=[{id:'app76',code:'APP76',name:'IPTV',packageName:'com.demo.iptv'},{id:'app71',code:'APP71',name:'SantaCall',packageName:'com.demo.santacall'}]
const accounts=[{id:'account1',name:'UA Account 01',currency:'USD',timezone:'Asia/Ho_Chi_Minh',users:'ua1,ua2',sharedEmails:'admin@demo.local, minh@demo.local, linh@demo.local',customerId:'000-000-0001'},{id:'account2',name:'UA Account 02',currency:'USD',timezone:'Asia/Ho_Chi_Minh',users:'ua1',sharedEmails:'admin@demo.local, minh@demo.local',customerId:'000-000-0002'}]
const conversions:Conversion[]=[{id:'conv-install',account:'account1',app:'app76',name:'APP76_IPTV_install',source:'Google Play',event:'install',optimization:'Primary',value:'None',fallback:'0',count:'One',window:'30'},{id:'conv-roas',account:'account1',app:'app76',name:'APP76_IPTV_ad_impression',source:'Firebase / GA4',event:'ad_impression',optimization:'Primary',value:'Dynamic',fallback:'0',count:'Every',window:'30'}]
conversions.push({id:'conv-a2-install',account:'account2',app:'app76',name:'APP76_IPTV_install_A2',source:'Google Play',event:'install',optimization:'Primary',value:'None',fallback:'0',count:'One',window:'30'},{id:'conv-71-install',account:'account1',app:'app71',name:'APP71_SantaCall_install',source:'Google Play',event:'install',optimization:'Primary',value:'None',fallback:'0',count:'One',window:'30'},{id:'conv-71-roas',account:'account1',app:'app71',name:'APP71_SantaCall_ad_impression',source:'Firebase / GA4',event:'ad_impression',optimization:'Primary',value:'Dynamic',fallback:'0',count:'Every',window:'30'})
const creatives=[{id:'creative1',name:'IPTV · General English',headlines:'Your IPTV Player\nStream Your Playlists\nWatch on Your Phone',descriptions:'Load your M3U playlists and enjoy compatible streams.\nManage your IPTV sources in one place.',videos:'',images:[]}]
return {accounts,apps,conversions,creatives,markets:[{id:'us',name:'US',include:'US',exclude:'',worldwide:false},{id:'tier1',name:'Tier1',include:'US, GB, CA, AU, NZ',exclude:'',worldwide:false},{id:'tier2',name:'Tier2',include:'BR, MX, TH',exclude:'',worldwide:false},{id:'ww',name:'WW',include:'',exclude:'',worldwide:true}],users:[{id:'admin',name:'Admin',email:'admin@demo.local',role:'Admin',active:true,theme:'system'},{id:'ua1',name:'Minh · UA',email:'minh@demo.local',role:'UA',active:true,theme:'system'},{id:'ua2',name:'Linh · UA',email:'linh@demo.local',role:'UA',active:true,theme:'system'}],campaigns:[newCampaign({id:'existing-1',market:'us',bid:'0.15',date:'2026-12-20',status:'Paused',groups:[newGroup(),newGroup('creative1',2)]})],draft:[newCampaign({groups:[newGroup(),newGroup('creative1',2)]}),newCampaign({market:'tier1',type:'Roas',bid:'70',budget:'100',installConversion:'conv-install',inAppConversions:['conv-roas'],groups:[newGroup(),newGroup('creative1',2),newGroup('creative1',3)]})],templates:[],audit:[],jobs:[],languages:['English','All languages','Vietnamese','Japanese','Korean','French','German','Spanish']}
}
