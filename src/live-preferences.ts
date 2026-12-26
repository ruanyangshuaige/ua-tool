import type {Account} from './ads-types.ts'
import type {Strategy} from './model.ts'
export type QuickPreference={market:string;creative:string;budget:string;groups:string;language:string}
export type LivePreference={customerId:string;appId:string;strategy:Strategy;targetEnabled:boolean;cpiBid:string;roasBid:string;quick?:QuickPreference}
export const defaultPreference=(customerId:string):LivePreference=>({customerId,appId:'',strategy:'CPI',targetEnabled:true,cpiBid:'0.2',roasBid:'70'})
export const advertiserAccounts=(accounts:Account[])=>accounts.filter(a=>!a.manager&&a.status==='ENABLED')
export const chooseAccount=(accounts:Account[],prefs:LivePreference[],current='')=>{
 const eligible=advertiserAccounts(accounts)
 return eligible.find(a=>a.id===current)?.id||prefs.find(p=>eligible.some(a=>a.id===p.customerId))?.customerId||eligible[0]?.id||''
}
export function validQuickPreference(q:any):q is QuickPreference {
 return !!q&&typeof q==='object'&&['market','creative','language'].every(k=>typeof q[k]==='string'&&q[k].length>0&&q[k].length<=180)&&typeof q.budget==='string'&&q.budget.length<=24&&/^\d+(\.\d{1,6})?$/.test(q.budget)&&Number(q.budget)>0&&typeof q.groups==='string'&&/^\d{1,2}$/.test(q.groups)&&+q.groups>=1&&+q.groups<=50
}
export function validPreference(p:any):p is LivePreference {
 return !!p&&typeof p.customerId==='string'&&/^\d{10}$/.test(p.customerId)&&typeof p.appId==='string'&&p.appId.length<=180&&(p.strategy==='CPI'||p.strategy==='Roas')&&typeof p.targetEnabled==='boolean'&&[p.cpiBid,p.roasBid].every(v=>typeof v==='string'&&v.length<=24&&/^\d+(\.\d+)?$/.test(v)&&Number(v)>0&&Number.isFinite(Number(v)))&&(p.quick===undefined||validQuickPreference(p.quick))
}
export function appSuggestion(accountName:string,installName:string,pkg:string,single:boolean){
 const displayName=installName.replace(/\s*\(Android\)\s*installs.*$/i,'').trim()||pkg
 const match=(single?accountName:displayName).match(/^\s*(?:\[[^\]]+\]\s*)?(APP\s*\d+)\s*[-–_: ]+\s*(.+)$/i)
 const suggestedName=match?.[2].split(':')[0].trim().slice(0,80)||''
 return {displayName,suggestedCode:match?.[1].replace(/\s/g,'').toUpperCase()||'',suggestedName}
}
