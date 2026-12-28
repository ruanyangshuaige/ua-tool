export type ManagedCampaign={
 id:string;name:string;app:string;status:string;strategy:'CPI'|'ROAS'|'Other';goal:string;biddingType:string;portfolio:boolean;
 bid:number|null;bidField:string;budget:number|null;budgetResource:string;budgetShared:boolean;budgetPeriod:string;
 geo:string[];excludedGeo:string[];geoKnown:boolean;languages:string[];languageKnown:boolean;locationOption?:string;
 cost:number|null;installs:number|null;value:number|null
}
export type ManageChange={budget?:{mode:'set'|'increase'|'decrease'|'increasePercent'|'decreasePercent';value:number};cpi?:number;roas?:number;status?:'PAUSED'|'ENABLED'}
export type ManageInput={customerId:string;ids:string[];change:ManageChange}
export type ChangeRow={id:string;name:string;before:{budget:number|null;bid:number|null;status:string};after:{budget:number|null;bid:number|null;status:string};strategy:string}
export type ManageJob={id:string;createdAt:number;expiresAt:number;status:'VALIDATED'|'APPLYING'|'APPLIED'|'REJECTED'|'UNKNOWN';rows:ChangeRow[];error:string}
export type ReportPeriod='TODAY'|'YESTERDAY'|'LAST_7_DAYS'|'LAST_30_DAYS'|'CUSTOM'
export type ReportRange={period:ReportPeriod;start?:string;end?:string}
export const ratio=(numerator:number|null,denominator:number|null)=>numerator!==null&&denominator!==null&&denominator>0?numerator/denominator:null
export const budgetAfter=(before:number,change:NonNullable<ManageChange['budget']>)=>Math.round((change.mode==='set'?change.value:change.mode==='increase'?before+change.value:change.mode==='decrease'?before-change.value:change.mode==='increasePercent'?before*(1+change.value/100):before*(1-change.value/100))*1e6)/1e6
// Alert analysis is pure and has no scheduler, network or automatic mutation. Future Telegram integration can consume this.
export type SpendWindow={cost:number;value:number;complete:boolean;currency:string}
export type AlertRule={minSpend:number;spendMultiplier:number;maxRoasPercent:number}
export function spendAlert(current:SpendWindow,baseline:SpendWindow,rule:AlertRule){
 if(!current.complete||!baseline.complete||current.currency!==baseline.currency||![current.cost,current.value,baseline.cost,rule.minSpend,rule.spendMultiplier,rule.maxRoasPercent].every(Number.isFinite)||baseline.cost<=0||current.cost<=0||current.value<0||rule.minSpend<=0||rule.spendMultiplier<=1||rule.maxRoasPercent<0)return null
 const roas=current.value/current.cost*100,multiplier=current.cost/baseline.cost
 return current.cost>=rule.minSpend&&multiplier>=rule.spendMultiplier&&roas<rule.maxRoasPercent?{cost:current.cost,roas,multiplier,currency:current.currency}:null
}
