import {RuleError} from '../src/sync-model.ts'
import {micros} from './publish-plan.ts'
import {budgetAfter,type ManagedCampaign,type ManageInput,type ChangeRow,type ReportRange} from '../src/manage-model.ts'
export type EditOperation={campaignOperation?:{update:Record<string,unknown>;updateMask:string};campaignBudgetOperation?:{update:Record<string,unknown>;updateMask:string}}
const fail=(s:string):never=>{throw new RuleError(s,400)}
export const campaignId=(x:unknown):x is string=>typeof x==='string'&&/^\d{1,20}$/.test(x)
export const customerId=(x:unknown):string=>{if(typeof x!=='string'||!/^\d{10}$/.test(x))throw new RuleError('Invalid customer ID');return x}
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1e8
export function parseManage(body:any):ManageInput{
 const cid=customerId(body?.customerId),ids=body?.ids,c=body?.change
 if(!Array.isArray(ids)||!ids.length||ids.length>20||!ids.every(campaignId)||new Set(ids).size!==ids.length||!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(x=>!['budget','cpi','roas','status'].includes(x)))return fail('Select 1–20 unique campaigns and supported changes')
 if(c.budget!==undefined&&(!c.budget||!['set','increase','decrease','increasePercent','decreasePercent'].includes(c.budget.mode)||!positive(c.budget.value)))return fail('Invalid budget change')
 if(c.cpi!==undefined&&!positive(c.cpi)||c.roas!==undefined&&(!positive(c.roas)||c.roas<1||c.roas>100000)||c.status!==undefined&&!['PAUSED','ENABLED'].includes(c.status))return fail('Invalid bid or status')
 if(!c.budget&&c.cpi===undefined&&c.roas===undefined&&!c.status)return fail('Select a change')
 return {customerId:cid,ids:[...ids].sort(),change:{...(c.budget?{budget:{mode:c.budget.mode,value:c.budget.value}}:{}),...(c.cpi!==undefined?{cpi:c.cpi}:{}),...(c.roas!==undefined?{roas:c.roas}:{}),...(c.status?{status:c.status}:{})}}
}
export function reportRange(p:URLSearchParams):ReportRange{
 const period=p.get('period')||'LAST_7_DAYS'
 if(['TODAY','YESTERDAY','LAST_7_DAYS','LAST_30_DAYS'].includes(period))return {period:period as ReportRange['period']}
 const start=p.get('start')||'',end=p.get('end')||'',valid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
 if(period!=='CUSTOM'||!valid(start)||!valid(end)||start>end||Date.parse(end)-Date.parse(start)>90*86400000)return fail('Choose a valid custom range of at most 91 days.')
 return {period:'CUSTOM',start,end}
}
const amount=(n:number)=>micros(n.toFixed(6))
export function makeEditPlan(input:ManageInput,campaigns:ManagedCampaign[]){
 const operations:EditOperation[]=[],rows:ChangeRow[]=[],fingerprint:unknown[]=[],seen=new Set<string>()
 for(const id of input.ids){
  const c=campaigns.find(x=>x.id===id)
  if(!c||!['ENABLED','PAUSED'].includes(c.status))return fail('Campaign is no longer available for editing: '+id)
  const before={budget:c.budget,bid:c.bid,status:c.status},after={...before},change=input.change
  const edit:Record<string,unknown>={resourceName:'customers/'+input.customerId+'/campaigns/'+id},mask:string[]=[]
  if(change.budget){
   if(c.budget===null||c.budgetShared||c.budgetPeriod!=='DAILY'||!new RegExp('^customers/'+input.customerId+'/campaignBudgets/\\d+$').test(c.budgetResource)||seen.has(c.budgetResource))return fail('Cannot change shared, non-daily or unverified budget: '+c.name)
   seen.add(c.budgetResource);const next=budgetAfter(c.budget,change.budget)
   const amountMicros=amount(next);after.budget=Number(amountMicros)/1e6
   if(after.budget!==before.budget)operations.push({campaignBudgetOperation:{update:{resourceName:c.budgetResource,amountMicros},updateMask:'amount_micros'}})
  }
  const bid=c.strategy==='CPI'?change.cpi:c.strategy==='ROAS'?change.roas:undefined
  if(bid!==undefined){
   if(c.portfolio||!c.bidField||c.bid===null)return fail('Unsupported or portfolio bidding strategy: '+c.name)
   if(c.bidField==='target_cpa.target_cpa_micros'){edit.targetCpa={targetCpaMicros:amount(bid)}}
   else if(c.bidField==='maximize_conversions.target_cpa_micros'){edit.maximizeConversions={targetCpaMicros:amount(bid)}}
   else if(c.bidField==='target_roas.target_roas'){edit.targetRoas={targetRoas:bid/100}}
   else if(c.bidField==='maximize_conversion_value.target_roas'){edit.maximizeConversionValue={targetRoas:bid/100}}
   else return fail('Unsupported bidding target')
   after.bid=c.strategy==='CPI'?Number(amount(bid))/1e6:bid
   if(before.bid!==after.bid)mask.push(c.bidField)
   else {delete edit.targetCpa;delete edit.maximizeConversions;delete edit.targetRoas;delete edit.maximizeConversionValue}
  }
  if(change.status&&change.status!==c.status){edit.status=change.status;mask.push('status');after.status=change.status}
  if(mask.length)operations.push({campaignOperation:{update:edit,updateMask:mask.join(',')}})
  rows.push({id,name:c.name,before,after,strategy:c.strategy})
  fingerprint.push({id,name:c.name,app:c.app,goal:c.goal,biddingType:c.biddingType,portfolio:c.portfolio,bidField:c.bidField,budgetResource:c.budgetResource,budgetShared:c.budgetShared,budgetPeriod:c.budgetPeriod,before})
 }
 if(!operations.length)return fail('No applicable changes for selected campaigns.')
 return {operations,rows,fingerprint}
}
