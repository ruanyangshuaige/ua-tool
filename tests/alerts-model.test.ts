import assert from 'node:assert/strict'
import {test} from 'node:test'
import {addAlertDefaults,alertDefaults,validSettings,evaluateAlerts,reportWindows,notificationCandidates,type AlertDataset} from '../src/alerts-model.ts'
const s=alertDefaults()
const day='2026-12-27',today='2026-12-28'
function dataset():AlertDataset{
 const daily:AlertDataset['daily']={'1':{},'2':{}}
 for(let i=0;i<8;i++){const d=new Date('2026-12-27T00:00:00Z');d.setUTCDate(d.getUTCDate()-i);const k=d.toISOString().slice(0,10);daily['1'][k]={cost:100,value:0,conversions:100,installs:i?120:25};daily['2'][k]={cost:100,value:110,conversions:100,installs:null}}
 return {currency:'USD',timeZone:'Asia/Bangkok',today,day,cutoff:11,warnings:[],campaigns:[{id:'1',name:'CPI',app:'com.test.app',strategy:'CPI',bid:1,budget:100,budgetShared:false,budgetPeriod:'DAILY'},{id:'2',name:'ROAS',app:'com.test.app',strategy:'ROAS',bid:70,budget:100,budgetShared:false,budgetPeriod:'DAILY'}],daily,hourly:{'1':{current:{cost:100,value:0,conversions:0,installs:null},baseline:{cost:20,value:0,conversions:0,installs:null}},'2':{current:{cost:100,value:0,conversions:0,installs:null},baseline:{cost:20,value:10,conversions:0,installs:null}}}}
}
test('existing alert rules remain enabled and value rules exclude CPI',()=>{const x=evaluateAlerts(dataset(),s).filter(e=>e.bad);assert.deepEqual(x.map(e=>e.rule).sort(),['drop','highCpi','noRevenue','scale','spike']);assert(x.filter(e=>e.rule==='spike'||e.rule==='noRevenue').every(e=>e.campaignId==='2'))})
test('missing data and shared budget suppress affected rules',()=>{const d=dataset();delete d.daily['1']['2026-12-24'];d.campaigns[1].budgetShared=true;d.daily['1'][day].installs=null;assert.deepEqual(evaluateAlerts(d,s).filter(e=>e.bad).map(e=>e.rule).sort(),['noRevenue','spike'])})
test('settings validation, timezone and lag',()=>{assert(validSettings(s));assert(!validSettings({...s,interval:1}));assert(!validSettings({...s,spike:{...s.spike,minSpend:-1}}));assert.deepEqual(reportWindows(Date.parse('2026-12-28T07:00:00Z'),'Asia/Bangkok',3),{today,day,previous:day,start:'2026-12-20',cutoff:11});assert.equal(reportWindows(Date.parse('2026-12-27T18:00:00Z'),'Asia/Bangkok',3).day,'2026-12-26')})
test('deduplicate, cooldown, recovery and critical priority',()=>{const d=dataset(),e=evaluateAlerts(d,s).filter(x=>x.bad),t=Date.now();const first=notificationCandidates(e,[],s,t);assert.equal(first.candidates.length,5);assert.equal(first.candidates[0].evaluation.severity,'critical');const old=first.candidates.map(x=>x.incident);assert.equal(notificationCandidates(e,old,s,t+86400000).candidates.length,0);const next=e.find(x=>x.rule==='spike')!;const a={...next,window:today+' H12'};assert.equal(notificationCandidates([a],old,s,t+60000).candidates.length,0);assert.equal(notificationCandidates([a],old,s,t+s.cooldown*60000).candidates.length,1);assert.equal(notificationCandidates([{...a,bad:false}],old,s,t+60000).candidates[0].kind,'RECOVERY')})

test('legacy subscriptions retain settings with new rules disabled',()=>{
 const {noResults,lowRoas,underPacing,...legacy}=alertDefaults()
 const upgraded=addAlertDefaults({...legacy,enabled:true})
 assert(validSettings(upgraded))
 assert.equal(upgraded.enabled,true)
 assert(!upgraded.noResults.enabled&&!upgraded.lowRoas.enabled&&!upgraded.underPacing.enabled)
 assert(!validSettings(addAlertDefaults({...legacy,lowRoas:null})))
})
test('operational alerts use reported results, current ROAS target and complete budget days',()=>{
 const cfg=alertDefaults()
 cfg.noResults.enabled=cfg.lowRoas.enabled=cfg.underPacing.enabled=true
 const data=dataset()
 data.daily['1'][day].installs=0
 data.daily['2'][day].value=40
 data.daily['2'][day].cost=20
 data.daily['2']['2026-12-26'].cost=10
 assert(evaluateAlerts(data,cfg).some(e=>e.rule==='noResults'&&e.campaignId==='1'&&e.bad))
 assert(evaluateAlerts(data,cfg).some(e=>e.rule==='underPacing'&&e.campaignId==='2'&&e.bad))
 data.daily['2'][day].cost=100
 assert(evaluateAlerts(data,cfg).some(e=>e.rule==='lowRoas'&&e.bad))
 data.daily['1'][day].installs=null
 delete data.daily['2']['2026-12-26']
 const alerts=evaluateAlerts(data,cfg)
 assert(!alerts.some(e=>e.rule==='noResults'&&e.campaignId==='1'))
 assert(!alerts.some(e=>e.rule==='underPacing'&&e.campaignId==='2'))
})
