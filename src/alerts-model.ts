export const RULES=['cpiBudget','roasBudget','zeroInstalls','doubleBudget'] as const
export type RuleKey=typeof RULES[number]
export const RULE_LABEL:Record<RuleKey,string>={
 cpiBudget:'CPI · Chi vượt ngân sách',
 roasBudget:'ROAS · Chi vượt ngân sách và ROAS dưới target',
 zeroInstalls:'Đã chi tiền nhưng chưa có install',
 doubleBudget:'ROAS ≥ 120% · Cân nhắc tăng ngân sách gấp đôi',
}

export const ALERT_INTERVAL_MINUTES=15
export const ALERT_INTERVAL_MS=ALERT_INTERVAL_MINUTES*60_000

type RuleConfig={enabled:boolean}
export type AlertSettings={
 ruleVersion:2
 enabled:boolean;cooldown:number;app:string
 cpiBudget:RuleConfig;roasBudget:RuleConfig;zeroInstalls:RuleConfig&{minSpend:number};doubleBudget:RuleConfig
}

export const alertDefaults=():AlertSettings=>({
 ruleVersion:2,enabled:false,cooldown:240,app:'',
 cpiBudget:{enabled:true},roasBudget:{enabled:true},
 zeroInstalls:{enabled:true,minSpend:20},doubleBudget:{enabled:true},
})

const finite=(x:unknown,min:number,max:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max
export function addAlertDefaults(settings:unknown):unknown{
 if(!settings||typeof settings!=='object'||'ruleVersion' in settings)return settings
 const old=settings as Record<string,any>
 const defaults=alertDefaults()
 const minSpend=old.noResults?.minSpend
 return {...defaults,cooldown:old.cooldown,app:old.app,
  zeroInstalls:{enabled:true,minSpend:finite(minSpend,.01,1e7)?minSpend:defaults.zeroInstalls.minSpend}}
}

export function validSettings(x:any):x is AlertSettings{
 if(!x||x.ruleVersion!==2||typeof x.enabled!=='boolean'||![60,120,240,480,720,1440].includes(x.cooldown)||typeof x.app!=='string'||x.app.length>170||x.app&&!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(x.app))return false
 return RULES.every(k=>typeof x[k]?.enabled==='boolean')&&finite(x.zeroInstalls.minSpend,.01,1e7)
}

export const cleanSettings=(s:AlertSettings):AlertSettings=>({
 ruleVersion:2,enabled:s.enabled,app:s.app,cooldown:s.cooldown,
 cpiBudget:{enabled:s.cpiBudget.enabled},roasBudget:{enabled:s.roasBudget.enabled},
 zeroInstalls:{enabled:s.zeroInstalls.enabled,minSpend:s.zeroInstalls.minSpend},doubleBudget:{enabled:s.doubleBudget.enabled},
})

export type DailyMetric={cost:number;value:number;installs:number|null}
export type AlertCampaign={id:string;name:string;app:string;strategy:'CPI'|'ROAS'|'Other';bid:number|null;budget:number|null;budgetShared:boolean;budgetPeriod:string}
export type AlertDataset={campaigns:AlertCampaign[];currency:string;timeZone:string;day:string;daily:Record<string,DailyMetric>;warnings:string[]}
export type Evaluation={campaignId:string;name:string;app:string;rule:RuleKey;window:string;bad:boolean;reason:string;severity:'critical'|'warning'|'opportunity'}
const num=(n:number)=>Number(n.toFixed(2)).toString()
const pct=(a:number)=>num(a)+'%'

export function reportDay(now:number,timeZone:string){
 const parts = new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now)
 const date = Object.fromEntries(parts.map(part=>[part.type,part.value]))
 return date.year+'-'+date.month+'-'+date.day
}

export function evaluateAlerts(data:AlertDataset,s:AlertSettings):Evaluation[]{
 const out:Evaluation[]=[]
 const money=(n:number)=>num(n)+' '+data.currency
 for(const c of data.campaigns){
  const daily=data.daily[c.id]
  if(!daily||(s.app&&s.app!==c.app))continue
  const add=(rule:RuleKey,bad:boolean,reason:string,severity:Evaluation['severity'])=>out.push({
   campaignId:c.id,name:c.name,app:c.app,rule,window:data.day,bad,reason,severity,
  })
  const budget=c.budget!==null&&c.budget>0&&!c.budgetShared&&c.budgetPeriod==='DAILY'?c.budget:null
  const spend='Đã chi '+money(daily.cost)
  const budgetText=budget===null?'':spend+' / ngân sách ngày hiện tại '+money(budget)
  if(s.cpiBudget.enabled&&c.strategy==='CPI'&&budget!==null){
   add('cpiBudget',daily.cost>budget,budgetText,'warning')
  }
  if(s.zeroInstalls.enabled&&daily.installs!==null){
   add('zeroInstalls',daily.cost>=s.zeroInstalls.minSpend&&daily.installs===0,spend+' · '+num(daily.installs)+' install ghi nhận','critical')
  }
  if(c.strategy!=='ROAS'||daily.cost<=0)continue
  const actualRoas=daily.value/daily.cost*100
  if(s.roasBudget.enabled&&budget!==null&&c.bid!==null&&c.bid>0){
   add('roasBudget',daily.cost>budget&&actualRoas<c.bid,budgetText+' · ROAS '+pct(actualRoas)+' / target '+pct(c.bid),'critical')
  }
  if(s.doubleBudget.enabled&&budget!==null){
   add('doubleBudget',Math.round(daily.value*1e6)*5>=Math.round(daily.cost*1e6)*6,'ROAS '+pct(actualRoas)+' · '+spend+' · cân nhắc tăng ngân sách ngày từ '+money(budget)+' lên '+money(budget*2),'opportunity')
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
  }else if(p)quiet.push(next)
 }
 const rank=(x:Candidate)=>x.kind==='RECOVERY'?3:x.evaluation.severity==='critical'?0:x.evaluation.severity==='warning'?1:2
 return {candidates:candidates.sort((a,b)=>rank(a)-rank(b)||a.evaluation.campaignId.localeCompare(b.evaluation.campaignId)),quiet}
}
export type AlertEvent={id:string;createdAt:number;status:'SENDING'|'SENT'|'REJECTED'|'UNKNOWN';count:number;summary:string;error:string}
export type AlertStatus={configured:boolean;tokenConfigured:boolean;scheduledEnabled:boolean;destinationChanged:boolean;rulesChanged:boolean;owner:string|null;verifiedEmails:string[];teamPartial:boolean;owned:boolean;settings:AlertSettings;revision:number;currency:string;timeZone:string;nextDue:number|null;lastRun:number|null;lastStatus:string;lastError:string;events:AlertEvent[];isAdmin:boolean}
