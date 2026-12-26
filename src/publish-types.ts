import type {Campaign} from './model.ts'
export type PublishGroup={name:string;creative?:string;headlines:number;descriptions:number;images:number;videos:number}
export type PublishCampaign={draftId:string;name:string;app:string;currency:string;budget:string;strategy:string;target:string;include:string[];exclude:string[];language:string;groups:PublishGroup[];start:string;end:string;locationOption:string;conversions?:string[];existingId?:string}
export type PublishSummary={campaigns:PublishCampaign[];operations:number;account:string;customerId:string;reusableDrafts?:Campaign[]}
export type PublishReceipt={kind:string;name:string;resourceName:string}
export type PublishJob={id:string;status:'VALIDATED'|'CREATING'|'CREATED'|'REJECTED'|'UNKNOWN';createdAt:number;expiresAt:number;summary:PublishSummary;receipt:PublishReceipt[];error:string}
export type ExistingCampaign={id:string;name:string;status:string;app:string}
export type PublishMode={kind:'campaigns';draftIds:string[]}|{kind:'groups';campaignId:string;groups:{id:string;name:string;creativeId:string}[]}
export type PublishInput={customerId:string;mode:PublishMode;images:Record<string,string>;nonPolitical:true}
export const PUBLISH_IMAGE_LIMIT=8*1024*1024
export const PUBLISH_REQUEST_LIMIT=12*1024*1024
