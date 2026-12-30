export const RULES=['spike','highCpi','noRevenue','drop','scale','noResults','lowRoas','underPacing'] as const
export type RuleKey=typeof RULES[number]
export const RULE_LABEL:Record<RuleKey,string>={spike:'Spend spike + low ROAS',highCpi:'High CPI',noRevenue:'No conversion value',drop:'Conversion drop',scale:'Scaling opportunity',noResults:'Spend without results',lowRoas:'ROAS below target',underPacing:'Low budget utilization'}
export type RuleConfig={enabled:boolean;minSpend:number}
export type AlertSettings={
 enabled:boolean;interval:number;cooldown:number;lagHours:number;app:string;recovery:boolean;
 spike:RuleConfig&{multiplier:number;maxRoas:number};highCpi:RuleConfig&{aboveTarget:number;minInstalls:number};
 noRevenue:RuleConfig;drop:RuleConfig&{dropPercent:number;minBaseline:number};
 scale:RuleConfig&{aboveTarget:number;minBudgetUsed:number;days:number};
 noResults:RuleConfig;lowRoas:RuleConfig&{belowTarget:number};
 underPacing:{enabled:boolean;maxBudgetUsed:number;days:number}
}
export const alertDefaults=():AlertSettings=>({enabled:false,interval:30,cooldown:240,lagHours:3,app:'',recovery:true,
 spike:{enabled:true,minSpend:50,multiplier:2,maxRoas:50},highCpi:{enabled:true,minSpend:20,aboveTarget:50,minInstalls:20},
 noRevenue:{enabled:true,minSpend:50},drop:{enabled:true,minSpend:20,dropPercent:50,minBaseline:30},
 scale:{enabled:true,minSpend:30,aboveTarget:20,minBudgetUsed:80,days:3},
 noResults:{enabled:false,minSpend:20},lowRoas:{enabled:false,minSpend:50,belowTarget:30},
 underPacing:{enabled:false,maxBudgetUsed:30,days:2}})
// Saved subscriptions from older releases keep their rule choices.
export function addAlertDefaults(settings: unknown): unknown {
 if (!settings || typeof settings !== 'object') return settings
 const {noResults, lowRoas, underPacing} = alertDefaults()
 return {noResults, lowRoas, underPacing, ...settings}
}

const finite=(x:unknown,min:number,max:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max
export function validSettings(x:any):x is AlertSettings{
 if(!x||typeof x!=='object'||typeof x.enabled!=='boolean'||typeof x.recovery!=='boolean'||![15,30,60].includes(x.interval)||![60,120,240,480,720,1440].includes(x.cooldown)||!Number.isInteger(x.lagHours)||x.lagHours<2||x.lagHours>12||typeof x.app!=='string'||x.app.length>170||x.app&&!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(x.app))return false
 if(RULES.some(k=>!x[k]||typeof x[k].enabled!=='boolean'||(k!=='underPacing'&&!finite(x[k].minSpend,.01,1e7))))return false
 return finite(x.lowRoas.belowTarget,1,100)&&finite(x.underPacing.maxBudgetUsed,1,99)&&Number.isInteger(x.underPacing.days)&&x.underPacing.days>=2&&x.underPacing.days<=7&&finite(x.spike.multiplier,1.1,100)&&finite(x.spike.maxRoas,0,100000)&&finite(x.highCpi.aboveTarget,1,1000)&&finite(x.highCpi.minInstalls,1,1e7)&&finite(x.drop.dropPercent,1,100)&&finite(x.drop.minBaseline,1,1e7)&&finite(x.scale.aboveTarget,0,1000)&&finite(x.scale.minBudgetUsed,1,200)&&Number.isInteger(x.scale.days)&&x.scale.days>=2&&x.scale.days<=7
}
export const cleanSettings=(s:AlertSettings):AlertSettings=>({enabled:s.enabled,app:s.app,interval:s.interval,cooldown:s.cooldown,lagHours:s.lagHours,recovery:s.recovery,
 spike:{enabled:s.spike.enabled,minSpend:s.spike.minSpend,multiplier:s.spike.multiplier,maxRoas:s.spike.maxRoas},highCpi:{enabled:s.highCpi.enabled,minSpend:s.highCpi.minSpend,aboveTarget:s.highCpi.aboveTarget,minInstalls:s.highCpi.minInstalls},
 noRevenue:{enabled:s.noRevenue.enabled,minSpend:s.noRevenue.minSpend},drop:{enabled:s.drop.enabled,minSpend:s.drop.minSpend,dropPercent:s.drop.dropPercent,minBaseline:s.drop.minBaseline},
 scale:{enabled:s.scale.enabled,minSpend:s.scale.minSpend,aboveTarget:s.scale.aboveTarget,minBudgetUsed:s.scale.minBudgetUsed,days:s.scale.days},
 noResults:{enabled:s.noResults.enabled,minSpend:s.noResults.minSpend},
 lowRoas:{enabled:s.lowRoas.enabled,minSpend:s.lowRoas.minSpend,belowTarget:s.lowRoas.belowTarget},
 underPacing:{enabled:s.underPacing.enabled,maxBudgetUsed:s.underPacing.maxBudgetUsed,days:s.underPacing.days}})
export type DailyMetric={cost:number;value:number;conversions:number;installs:number|null}
export type AlertCampaign={id:string;name:string;app:string;strategy:'CPI'|'ROAS'|'Other';bid:number|null;budget:number|null;budgetShared:boolean;budgetPeriod:string}
export type AlertDataset={campaigns:AlertCampaign[];currency:string;timeZone:string;today:string;day:string;cutoff:number;daily:Record<string,Record<string,DailyMetric>>;hourly:Record<string,{current:DailyMetric;baseline:DailyMetric}>;warnings:string[]}
export type Evaluation={campaignId:string;name:string;app:string;rule:RuleKey;window:string;bad:boolean;reason:string;severity:'critical'|'warning'|'opportunity'}
const num=(n:number)=>Number(n.toFixed(2)).toString()
const pct=(a:number)=>num(a)+'%'
const daysAgo=(d:string,n:number)=>{const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-n);return t.toISOString().slice(0,10)}
export function reportWindows(now:number,timeZone:string,lag:number){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]))
 const today=parts.year+'-'+parts.month+'-'+parts.day,hour=+parts.hour,day=daysAgo(today,hour>=lag?1:2)
 return {today,day,previous:daysAgo(today,1),start:daysAgo(day,7),cutoff:Math.max(0,hour-lag)}
}
export function evaluateAlerts(data:AlertDataset,s:AlertSettings):Evaluation[]{
 const out:Evaluation[]=[]
 for(const c of data.campaigns){
  if(s.app&&s.app!==c.app)continue
  const add=(rule:RuleKey,window:string,bad:boolean,reason:string,severity:Evaluation['severity'])=>out.push({campaignId:c.id,name:c.name,app:c.app,rule,window,bad,reason,severity})
  const money=(n:number)=>num(n)+' '+data.currency
  const h=data.hourly[c.id],d=data.daily[c.id]||{},last=d[data.day]
  if(h&&data.cutoff>0&&c.strategy==='ROAS'){
   const {current,baseline}=h,window=data.today+' H'+String(data.cutoff).padStart(2,'0'),roas=current.cost>0?current.value/current.cost*100:null
   if(s.spike.enabled&&baseline.cost>0&&roas!==null){
    const mult=current.cost/baseline.cost
    add('spike',window,current.cost>=s.spike.minSpend&&mult>=s.spike.multiplier&&roas<s.spike.maxRoas,'Spend '+money(current.cost)+' vs '+money(baseline.cost)+' cùng giờ hôm qua ('+num(mult)+'×); ROAS '+pct(roas)+(c.bid!==null?' / target '+pct(c.bid):''),'critical')
   }
   if(s.noRevenue.enabled&&current.cost>0)add('noRevenue',window,current.cost>=s.noRevenue.minSpend&&current.value===0,'Spend '+money(current.cost)+'; Google Ads conversion value '+money(current.value),'critical')
  }
  if (last && s.noResults.enabled && (c.strategy==='CPI'||c.strategy==='ROAS')) {
   const results = c.strategy==='CPI' ? last.installs : last.conversions
   if (results!==null) add('noResults',data.day,last.cost>=s.noResults.minSpend&&results===0,
    'Spend '+money(last.cost)+' · '+num(results)+(c.strategy==='CPI'?' installs':' primary conversions'),'critical')
  }
  if (last && s.lowRoas.enabled && c.strategy==='ROAS' && c.bid!==null && c.bid>0 && last.cost>0) {
   const roas = last.value/last.cost*100
   add('lowRoas',data.day,last.cost>=s.lowRoas.minSpend&&roas<c.bid*(1-s.lowRoas.belowTarget/100),
    'ROAS '+pct(roas)+' / target '+pct(c.bid)+' · spend '+money(last.cost),'warning')
  }
  if (s.underPacing.enabled && c.budget!==null && c.budget>0 && !c.budgetShared && c.budgetPeriod==='DAILY') {
   const costs=Array.from({length:s.underPacing.days},(_,i)=>d[daysAgo(data.day,i)]?.cost)
   const priorDelivery=d[daysAgo(data.day,s.underPacing.days)]?.cost
   if (costs.every(cost=>cost!==undefined) && priorDelivery!==undefined && priorDelivery>0) {
    const peak=Math.max(...costs as number[])/c.budget*100
    add('underPacing',data.day,peak<s.underPacing.maxBudgetUsed,
     s.underPacing.days+' complete days · daily spend ≤ '+pct(peak)+' of current budget ('+money(c.budget)+')','warning')
   }
  }
  if(last&&s.highCpi.enabled&&c.strategy==='CPI'&&c.bid!==null&&c.bid>0&&last.installs!==null&&last.installs>0){
   const actual=last.cost/last.installs
   add('highCpi',data.day,last.cost>=s.highCpi.minSpend&&last.installs>=s.highCpi.minInstalls&&actual>=c.bid*(1+s.highCpi.aboveTarget/100),'Actual CPI '+money(actual)+' vs target '+money(c.bid)+'; '+num(last.installs)+' installs; spend '+money(last.cost),'warning')
  }
  if(last&&s.drop.enabled&&(c.strategy==='CPI'||c.strategy==='ROAS')){
   const volume=(m:DailyMetric)=>c.strategy==='CPI'?m.installs:m.conversions
   const current=volume(last),values=Array.from({length:7},(_,i)=>d[daysAgo(data.day,i+1)]).map(m=>m?volume(m):null)
   // Require all seven reporting days and three days with volume; never infer a new campaign's missing baseline.
   if(current!==null&&values.every(v=>v!==null)&&values.filter(v=>v!==null&&v>0).length>=3){
    const baseline=(values as number[]).reduce((a,b)=>a+b,0)/7
    if(baseline>=s.drop.minBaseline){
     const drop=(1-current/baseline)*100
     add('drop',data.day,last.cost>=s.drop.minSpend&&drop>=s.drop.dropPercent,(c.strategy==='CPI'?'Installs ':'Google Ads conversions ')+num(current)+' vs '+num(baseline)+' trung bình 7 ngày; giảm '+pct(drop)+'; spend '+money(last.cost),'warning')
    }
   }
  }
  if(s.scale.enabled&&c.strategy==='ROAS'&&c.bid!==null&&c.bid>0&&c.budget!==null&&c.budget>0&&!c.budgetShared&&c.budgetPeriod==='DAILY'){
   const target=c.bid,budget=c.budget,period=Array.from({length:s.scale.days},(_,i)=>d[daysAgo(data.day,i)])
   if(period.every(m=>m&&m.cost>0)){
    const worst=Math.min(...period.map(m=>m.value/m.cost*100)),used=Math.min(...period.map(m=>m.cost/budget*100))
    add('scale',data.day,period.every(m=>m.cost>=s.scale.minSpend)&&worst>=target*(1+s.scale.aboveTarget/100)&&used>=s.scale.minBudgetUsed,s.scale.days+' ngày: ROAS thấp nhất '+pct(worst)+' / target '+pct(target)+'; spend mỗi ngày ≥ '+pct(used)+' budget hiện tại (chỉ gợi ý, không phải budget-limited status)','opportunity')
   }
  }
 }
 return out
}
export type Incident={campaignId:string;rule:RuleKey;lastWindow:string;active:boolean;lastSent:number;sentWindow:string}
export type Candidate={evaluation:Evaluation;kind:'ALERT'|'RECOVERY';incident:Incident}
export function notificationCandidates(evals:Evaluation[],previous:Incident[],settings:AlertSettings,now:number):{candidates:Candidate[];quiet:Incident[]}{
 const old=new Map(previous.map(i=>[i.campaignId+'|'+i.rule,i])),candidates:Candidate[]=[],quiet:Incident[]=[]
 for(const e of evals){
  const p=old.get(e.campaignId+'|'+e.rule)
  if(!p&&!e.bad)continue
  // Delayed or repeated reports never send another message for the same observation window.
  if(p&&e.window<=p.lastWindow)continue
  const next:Incident={campaignId:e.campaignId,rule:e.rule,lastWindow:e.window,active:e.bad,lastSent:p?.lastSent||0,sentWindow:p?.sentWindow||''}
  if(e.bad){
   if((!p||now-p.lastSent>=settings.cooldown*60000)&&p?.sentWindow!==e.window)candidates.push({evaluation:e,kind:'ALERT',incident:{...next,lastSent:now,sentWindow:e.window}})
   else quiet.push(next)
  }else if(p?.active){
   if(settings.recovery&&p.lastSent>0)candidates.push({evaluation:e,kind:'RECOVERY',incident:{...next,lastSent:now,sentWindow:e.window}})
   else quiet.push(next)
  }else if(p)quiet.push(next)
 }
 const rank=(x:Candidate)=>x.kind==='RECOVERY'?3:x.evaluation.severity==='critical'?0:x.evaluation.severity==='warning'?1:2
 return {candidates:candidates.sort((a,b)=>rank(a)-rank(b)||a.evaluation.campaignId.localeCompare(b.evaluation.campaignId)),quiet}
}
export type AlertEvent={id:string;createdAt:number;status:'SENDING'|'SENT'|'REJECTED'|'UNKNOWN';count:number;summary:string;error:string}
export type AlertStatus={configured:boolean;tokenConfigured:boolean;scheduledEnabled:boolean;destinationChanged:boolean;owner:string|null;verifiedEmails:string[];teamPartial:boolean;owned:boolean;settings:AlertSettings;revision:number;currency:string;timeZone:string;nextDue:number|null;lastRun:number|null;lastStatus:string;lastError:string;events:AlertEvent[];isAdmin:boolean}
