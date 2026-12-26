import {creativeMatchesPackage,newGroup,matrix,type Campaign,type Creative,type Group} from './model.ts'
export type CreativeMode='same'|'market'|'multiple'
export type CreativeAssignment={mode:CreativeMode;shared:string;byMarket:Record<string,string>;multiple:string[];groups:number}
export function creativesForPackage(creatives:Creative[],pkg:string){return creatives.filter(c=>creativeMatchesPackage(c,pkg)).sort((a,b)=>Number(!a.appPackage)-Number(!b.appPackage)||a.name.localeCompare(b.name))}
export function defaultCreative(creatives:Creative[],pkg:string){const exact=creatives.filter(c=>!!pkg&&c.appPackage===pkg);return exact.length===1?exact[0].id:''}
export const creativeLabel=(c:Creative)=>c.name+(c.appPackage?'':' · Unassigned / shared')
export function creativeAssignmentError(a:CreativeAssignment,markets:string[],creatives:Creative[],pkg:string){
 const allowed=new Set(creativesForPackage(creatives,pkg).map(c=>c.id))
 if(!markets.length)return 'Select at least one market.'
 if(a.mode!=='multiple'&&(!Number.isInteger(a.groups)||a.groups<1||a.groups>100))return 'Use 1–100 ad groups per campaign.'
 if(a.mode==='same'&&!allowed.has(a.shared))return 'Choose a creative for this app.'
 if(a.mode==='market'&&markets.some(m=>!allowed.has(a.byMarket[m])))return 'Choose a compatible creative for every selected market.'
 if(a.mode==='multiple'&&(!a.multiple.length||a.multiple.length>100||new Set(a.multiple).size!==a.multiple.length||a.multiple.some(id=>!allowed.has(id))))return 'Select 1–100 different compatible creative sets.'
 return ''
}
export function assignmentGroupCount(a:CreativeAssignment){return a.mode==='multiple'?a.multiple.length:a.groups}
function safeGroupBase(name:string){return (name.replace(/[\u0000-\u001f\u007f'"\\]/g,' ').replace(/\s+/g,' ').trim()||'Creative').slice(0,180)}
export function groupsForCreatives(ids:string[],creatives:Creative[],existing:Group[]=[]):Group[]{
 const taken=new Set(existing.map(g=>g.name.trim().toLowerCase()))
 return ids.map((id,i)=>{
  const c=creatives.find(c=>c.id===id);if(!c)throw Error('Creative not found')
  const base='AG '+String(existing.length+i+1).padStart(2,'0')+' · '+safeGroupBase(c.name)
  let name=base,n=2;while(taken.has(name.toLowerCase()))name=base+' '+n++
  taken.add(name.toLowerCase());return {...newGroup(id),name}
 })
}
export function creativeMatrix(base:Campaign,markets:string[],bids:string[],a:CreativeAssignment,creatives:Creative[],pkg:string){
 const error=creativeAssignmentError(a,markets,creatives,pkg);if(error)throw Error(error)
 return matrix(base,markets,bids,1).map(c=>({...c,groups:a.mode==='multiple'?groupsForCreatives(a.multiple,creatives):groupsForCreatives(Array.from({length:a.groups},()=>a.mode==='market'?a.byMarket[c.market]:a.shared),creatives)}))
}
