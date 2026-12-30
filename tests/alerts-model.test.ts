import assert from 'node:assert/strict'
import {test} from 'node:test'
import {RULES,addAlertDefaults,alertDefaults,validSettings,evaluateAlerts,reportDay,notificationCandidates,type AlertDataset} from '../src/alerts-model.ts'

const settings=alertDefaults()
const day='2026-12-27'
function dataset():AlertDataset{
 return {currency:'USD',timeZone:'Asia/Bangkok',day,warnings:[],campaigns:[
  {id:'1',name:'CPI',app:'com.test.app',strategy:'CPI',bid:1,budget:100,budgetShared:false,budgetPeriod:'DAILY'},
  {id:'2',name:'ROAS',app:'com.test.app',strategy:'ROAS',bid:70,budget:100,budgetShared:false,budgetPeriod:'DAILY'},
  {id:'3',name:'Scale',app:'com.test.app',strategy:'ROAS',bid:80,budget:50,budgetShared:false,budgetPeriod:'DAILY'},
 ],daily:{
  '1':{cost:101,value:0,installs:10},
  '2':{cost:110,value:55,installs:0},
  '3':{cost:20,value:24,installs:5},
 }}
}
const matches=(data:AlertDataset)=>evaluateAlerts(data,settings).filter(e=>e.bad)
test('four operational rules, including zero installs on ROAS and scale at exactly 120%',()=>{
 const active=matches(dataset())
 assert.deepEqual(active.map(e=>e.rule).sort(),[...RULES].sort())
 assert.equal(active.find(e=>e.rule==='zeroInstalls')?.campaignId,'2')
 assert.match(active.find(e=>e.rule==='doubleBudget')!.reason,/50 USD lên 100 USD/)
})
test('equal budget, ROAS at target, missing installs and below 120% do not fire',()=>{
 const d=dataset()
 d.daily['1'].cost=100
 d.daily['2']={cost:110,value:77,installs:null}
 d.daily['3'].value=23.99
 assert.deepEqual(matches(d),[])
 d.daily['2']={cost:20,value:0,installs:0}
 assert.deepEqual(matches(d).map(e=>e.rule),['zeroInstalls'])
})
test('missing ROAS target and shared budget suppress only rules that need them',()=>{
 const d=dataset()
 d.campaigns[0].budgetShared=true
 d.campaigns[1].bid=null
 d.campaigns[2].budgetShared=true
 assert.deepEqual(matches(d).map(e=>e.rule),['zeroInstalls'])
})
test('legacy subscriptions require an explicit save, keeping scope and schedule',()=>{
 const old={enabled:true,app:'com.test.app',interval:60,cooldown:240,lagHours:3,noResults:{minSpend:35}}
 const next=addAlertDefaults(old)
 assert(validSettings(next))
 assert.equal(next.enabled,false)
 assert.deepEqual(next.appScope,{mode:'selected',packages:[old.app]})
 assert.equal(next.cooldown,240)
 assert.equal(next.zeroInstalls.minSpend,35)
 assert(!validSettings({...next,zeroInstalls:{enabled:true,minSpend:-1}}))
})
test('current data follows account midnight rather than UTC or the previous day',()=>{
 assert.equal(reportDay(Date.parse('2026-12-27T17:15:00Z'),'Asia/Bangkok'),'2026-12-28')
 assert.equal(reportDay(Date.parse('2026-12-27T16:59:59Z'),'Asia/Bangkok'),'2026-12-27')
})
test('duplicate windows and cooldown suppress repeated messages',()=>{
 const active=matches(dataset()),now=Date.now()
 const first=notificationCandidates(active,[],settings,now)
 assert.equal(first.candidates.length,4)
 assert.equal(first.candidates[0].evaluation.severity,'critical')
 const old=first.candidates.map(x=>x.incident)
 assert.equal(notificationCandidates(active,old,settings,now+86400000).candidates.length,0)
 const next={...active[0],window:'2026-12-28'}
 assert.equal(notificationCandidates([next],old,settings,now+60000).candidates.length,0)
 assert.equal(notificationCandidates([next],old,settings,now+settings.cooldown*60000).candidates.length,1)
 assert.equal(notificationCandidates([{...next,bad:false}],old,settings,now+60000).candidates.length,0)
})

test('custom app scope filters all rules and preserves the previous single-app settings',()=>{
 const data=dataset()
 data.campaigns[1].app='com.other.app'
 const previous=addAlertDefaults({...settings,appScope:undefined,app:'com.test.app'})
 assert(!validSettings(previous))
 const {appScope,...v2}=settings
 const upgraded=addAlertDefaults({...v2,enabled:true,app:'com.test.app'})
 assert(validSettings(upgraded))
 assert.equal(upgraded.enabled,true)
 assert.deepEqual(upgraded.appScope,{mode:'selected',packages:['com.test.app']})
 assert.deepEqual(evaluateAlerts(data,upgraded).filter(e=>e.bad).map(e=>e.rule),['cpiBudget','doubleBudget'])
 assert(!validSettings({...settings,appScope:{mode:'selected',packages:[]}}))
 assert(!validSettings({...settings,appScope:{mode:'selected',packages:["quoted'"]}}))
 assert.deepEqual(matches(data).map(e=>e.rule).sort(),[...RULES].sort())
})
