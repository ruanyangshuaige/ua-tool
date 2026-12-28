import test from 'node:test'
import assert from 'node:assert/strict'
import {parseManage,makeEditPlan,reportRange} from '../worker/manage-plan.ts'
import {spendAlert,ratio,type ManagedCampaign} from '../src/manage-model.ts'
const cid='1234567890'
const base:ManagedCampaign={id:'1',name:'CPI',app:'com.example.app',status:'ENABLED',strategy:'CPI',goal:'OPTIMIZE_INSTALLS_TARGET_INSTALL_COST',biddingType:'TARGET_CPA',portfolio:false,bid:.2,bidField:'target_cpa.target_cpa_micros',budget:50,budgetResource:'customers/'+cid+'/campaignBudgets/11',budgetShared:false,budgetPeriod:'DAILY',geo:['US'],excludedGeo:[],geoKnown:true,languages:['English'],languageKnown:true,cost:12,installs:10,value:3}
const roas:ManagedCampaign={...base,id:'2',name:'ROAS',strategy:'ROAS',goal:'OPTIMIZE_RETURN_ON_ADVERTISING_SPEND',biddingType:'TARGET_ROAS',bid:70,bidField:'target_roas.target_roas',budgetResource:'customers/'+cid+'/campaignBudgets/12'}
const input=(change:object,ids=['1','2'])=>parseManage({customerId:cid,ids,change})
test('mixed strategy update only touches matching target fields, budget percent and pause',()=>{
 const p=makeEditPlan(input({budget:{mode:'increasePercent',value:20},cpi:.3,roas:80,status:'PAUSED'}),[base,roas])
 assert.deepEqual(p.rows.map(r=>r.after),[{budget:60,bid:.3,status:'PAUSED'},{budget:60,bid:80,status:'PAUSED'}])
 assert.deepEqual(p.operations[1],{campaignOperation:{update:{resourceName:'customers/'+cid+'/campaigns/1',targetCpa:{targetCpaMicros:'300000'},status:'PAUSED'},updateMask:'target_cpa.target_cpa_micros,status'}})
 assert.deepEqual(p.operations[3],{campaignOperation:{update:{resourceName:'customers/'+cid+'/campaigns/2',targetRoas:{targetRoas:.8},status:'PAUSED'},updateMask:'target_roas.target_roas,status'}})
})
test('CPI change leaves ROAS unchanged; no target change cannot invent a target',()=>{
 const p=makeEditPlan(input({cpi:.4}),[base,roas]);assert.equal(p.operations.length,1);assert.equal(p.rows[1].after.bid,70)
 assert.throws(()=>makeEditPlan(input({cpi:.4},['1']),[{...base,bid:null,bidField:''}]),/Unsupported/)
})
test('shared, unknown, non-daily budget and duplicate budget blocked',()=>{
 for(const c of [{...base,budgetShared:true},{...base,budgetPeriod:'CUSTOM_PERIOD'},{...base,budgetResource:'customers/9876543210/campaignBudgets/11'},{...base,budget:null}])assert.throws(()=>makeEditPlan(input({budget:{mode:'set',value:60}},['1']),[c]),/Cannot change/)
 assert.throws(()=>makeEditPlan(input({budget:{mode:'set',value:60}}),[base,{...roas,budgetResource:base.budgetResource}]),/Cannot change/)
})
test('negative budget, invalid fields, duplicate IDs, removed and portfolio edits rejected',()=>{
 assert.throws(()=>makeEditPlan(input({budget:{mode:'decreasePercent',value:101}},['1']),[base]))
 assert.throws(()=>input({status:'REMOVED'}))
 assert.throws(()=>input({campaignResource:'foreign'}))
 assert.throws(()=>input({cpi:.2},['1','1']))
 assert.throws(()=>makeEditPlan(input({status:'ENABLED'},['1']),[{...base,status:'REMOVED'}]))
 assert.throws(()=>makeEditPlan(input({cpi:.3},['1']),[{...base,portfolio:true}]))
})
test('budget amount actions and maximize target fields',()=>{
 const p=makeEditPlan(input({budget:{mode:'decrease',value:10},cpi:.25},['1']),[{...base,bidField:'maximize_conversions.target_cpa_micros'}])
 assert.equal(p.rows[0].after.budget,40);assert.equal(p.operations[1].campaignOperation?.updateMask,'maximize_conversions.target_cpa_micros')
})
test('custom ranges constrained and ratios avoid divide by zero',()=>{
 assert.deepEqual(reportRange(new URLSearchParams('period=TODAY')),{period:'TODAY'})
 assert.throws(()=>reportRange(new URLSearchParams('period=CUSTOM&start=2026-02-30&end=2026-03-01')))
 assert.throws(()=>reportRange(new URLSearchParams('period=CUSTOM&start=2026-01-01&end=2026-12-01')))
 assert.equal(ratio(1,0),null);assert.equal(ratio(null,2),null);assert.equal(ratio(5,10),.5)
})
test('future alert rule only flags complete comparable windows, never acts',()=>{
 const current={cost:100,value:30,currency:'USD',complete:true},baseline={cost:40,value:30,currency:'USD',complete:true},rule={minSpend:50,spendMultiplier:2,maxRoasPercent:50}
 assert.deepEqual(spendAlert(current,baseline,rule),{cost:100,roas:30,multiplier:2.5,currency:'USD'})
 assert.equal(spendAlert({...current,complete:false},baseline,rule),null)
 assert.equal(spendAlert(current,{...baseline,currency:'EUR'},rule),null)
 assert.equal(spendAlert({...current,value:60},baseline,rule),null)
})
