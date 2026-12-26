import {appImageCheck,encodedImageDimensions} from '../src/image-spec.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {makePlan,requiredTargets,digest,receipts,micros,codes} from '../worker/publish-plan.ts'
import {catalogState} from '../src/live-model.ts'
import {initialState,newCampaign,newGroup,autoBidding} from '../src/model.ts'
import type {PublishInput} from '../src/publish-types.ts'
import type {Conversion} from '../src/ads-types.ts'
const cid='1234567890',pkg='com.demo.iptv',shared=initialState(),user=shared.users[1]
const conv=(id:string,patch:Partial<Conversion>={}):Conversion=>({id,name:id,status:'ENABLED',type:'FIREBASE_ANDROID_CUSTOM',category:'DEFAULT',appId:pkg,event:'ad_impression',primary:true,counting:'MANY_PER_CLICK',defaultValue:0,alwaysDefault:false,owner:'customers/'+cid,resourceName:'customers/'+cid+'/conversionActions/'+id,...patch})
const fixture=()=>{const s=catalogState({account:{id:cid,name:'APP76 IPTV',manager:false,currency:'USD',timeZone:'Asia/Bangkok',status:'ENABLED',via:''},appIds:[pkg],conversions:[conv('1',{type:'GOOGLE_PLAY_DOWNLOAD',event:''}),conv('2')],warnings:[]},user,structuredClone(shared))
 const account=s.accounts[0].id,app=s.apps[0].id
 for(const type of ['CPI','Roas'] as const)s.draft.push(newCampaign({account,app,type,market:'us',budget:'50',bid:type==='CPI'?'0.2':'73',status:'Enabled',groups:[{...newGroup(),status:'Enabled'}],...autoBidding(s.conversions,account,app,type)}))
 const input:PublishInput={customerId:cid,mode:{kind:'campaigns',draftIds:s.draft.map(c=>c.id)},images:{},nonPolitical:true}
 return {s,input}
}
const targets={geo:{US:'geoTargetConstants/2840'},lang:{English:'languageConstants/1000'}}
test('CPI and ROAS map API enums, micros, ratio, actual conversion resource, both statuses forced PAUSED',async()=>{
 const {s,input}=fixture(),p=await makePlan(s,input,targets)
 const campaigns=p.operations.flatMap(x=>x.campaignOperation?[x.campaignOperation.create]:[]) as any[]
 assert.equal(campaigns.length,2);assert.equal(campaigns[0].targetCpa.targetCpaMicros,'200000');assert.equal(campaigns[0].appCampaignSetting.biddingStrategyGoalType,'OPTIMIZE_INSTALLS_TARGET_INSTALL_COST')
 assert.equal(campaigns[1].targetRoas.targetRoas,.73);assert.equal(campaigns[1].appCampaignSetting.biddingStrategyGoalType,'OPTIMIZE_RETURN_ON_ADVERTISING_SPEND')
 assert.deepEqual(campaigns[0].selectiveOptimization.conversionActions,['customers/'+cid+'/conversionActions/1'])
 assert.deepEqual(campaigns[1].selectiveOptimization.conversionActions,['customers/'+cid+'/conversionActions/1','customers/'+cid+'/conversionActions/2'])
 for(const op of p.operations){if(op.campaignOperation||op.adGroupOperation)assert.equal(Object.values(op)[0].create.status,'PAUSED');assert.deepEqual(Object.keys(Object.values(op)[0]),['create'])}
 assert.equal(p.operations.filter(x=>x.campaignBudgetOperation).length,2)
 assert(p.operations.some(x=>x.adGroupAdOperation));assert.equal(p.summary.campaigns.length,2)
 assert.equal(new Set(p.operations.flatMap(x=>Object.values(x).map(v=>v.create.resourceName).filter(Boolean))).size,p.operations.flatMap(x=>Object.values(x).map(v=>v.create.resourceName).filter(Boolean)).length)
})
test('optional target switches standard strategy; Worldwide exclusions and all languages explicit',async()=>{
 const {s,input}=fixture();for(const c of s.draft){c.targetEnabled=false;c.market='ww';c.language='All languages'}
 s.markets.find(m=>m.id==='ww')!.exclude='US'
 const p=await makePlan(s,input,{geo:targets.geo,lang:{}}),c=p.operations.filter(x=>x.campaignOperation).map(x=>x.campaignOperation.create)
 assert('maximizeConversions' in c[0]);assert('maximizeConversionValue' in c[1]);assert(!('targetRoas' in c[1]));assert.deepEqual(requiredTargets(s,s.draft),{geo:['US'],lang:[]})
 const criteria=p.operations.filter(x=>x.campaignCriterionOperation);assert(criteria.every(x=>x.campaignCriterionOperation.create.negative===true))
})
test('unresolved GEO and stale conversion rejected rather than broadening targeting',async()=>{const {s,input}=fixture();await assert.rejects(()=>makePlan(s,input,{geo:{},lang:targets.lang}),/Unresolved GEO/);s.conversions=[];await assert.rejects(()=>makePlan(s,input,targets),/install conversion/);assert.deepEqual(codes('US, uk, GB'),['US','GB']);assert.throws(()=>codes("United States"));assert.equal(micros('50.01'),'50010000')})
// Synthetic JPEG SOF headers exercise the header parser; no upstream image decoding in unit tests.
const jpegHeader=(w:number,h:number)=>Uint8Array.from([255,216,255,192,0,11,8,h>>8,h&255,w>>8,w&255,1,1,17,0,255,217])
test('App image ratios and dimensions match supported formats',()=>{
 for(const [w,h] of [[1200,1200],[200,200],[1200,628],[600,314],[1200,1500],[320,400]])assert.equal(appImageCheck(w,h).error,'')
 for(const [w,h] of [[1080,1920],[1920,1080],[100,100],[300,375],[599,314],[0,0]])assert(appImageCheck(w,h).error)
 assert.deepEqual(encodedImageDimensions(jpegHeader(1200,1500)),{width:1200,height:1500})
 const png=new Uint8Array(33);png.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);const v=new DataView(png.buffer);v.setUint32(16,1200);v.setUint32(20,628)
 assert.deepEqual(encodedImageDimensions(png),{width:1200,height:628})
 assert.equal(encodedImageDimensions(Uint8Array.from([255,216,255,0,1,2])),null)
 assert.equal(encodedImageDimensions(jpegHeader(200,200).slice(0,8)),null)
})
test('Worker rejects unsupported original dimensions even if metadata claims valid ratio',async()=>{
 const {s,input}=fixture(),bytes=jpegHeader(1080,1920),id=await digest(bytes)
 s.creatives[0].images=[{id,name:'vertical.jpg',width:1200,height:1500,size:bytes.length,preview:'thumbnail'}]
 input.images[id]=Buffer.from(bytes).toString('base64')
 await assert.rejects(()=>makePlan(s,input,targets),/vertical.jpg: 1080 × 1920.*unsupported image ratio/)
})
test('original bytes are required and verified, shared image/video deduplicated',async()=>{
 const {s,input}=fixture(),bytes=jpegHeader(200,200),id=await digest(bytes)
 s.creatives[0].images=[{id,name:'test.jpg',width:200,height:200,size:bytes.length,preview:'thumbnail'}];s.creatives[0].videos='https://youtu.be/abcdefghijk'
 await assert.rejects(()=>makePlan(s,input,targets),/Original image missing/)
 input.images[id]=Buffer.from(bytes).toString('base64')
 const p=await makePlan(s,input,targets);assert.equal(p.operations.filter(x=>x.assetOperation).length,2)
 const assets=p.operations.slice(0,2).map(op=>op.assetOperation.create)
 assert.equal(assets[0].type,'IMAGE');assert.equal(assets[0].name,'UA Image '+id.slice(0,32))
 assert.equal(assets[1].type,'YOUTUBE_VIDEO');assert.equal(assets[1].name,'UA YouTube abcdefghijk')
 for(const op of p.operations.filter(op=>op.adGroupAdOperation)){const ad=(op.adGroupAdOperation.create.ad as any).appAd;assert.deepEqual(ad.images,[{asset:assets[0].resourceName}]);assert.deepEqual(ad.youtubeVideos,[{asset:assets[1].resourceName}])}
 assert.equal(p.labels[0].kind,'asset');assert.equal(p.labels[1].kind,'asset')
 input.images[id]=Buffer.from(jpegHeader(201,200)).toString('base64');await assert.rejects(()=>makePlan(s,input,targets),/hash mismatch/)
})
test('existing campaign only creates PAUSED groups and ads, no campaign or budget change',async()=>{
 const {s,input}=fixture();input.mode={kind:'groups',campaignId:'111',groups:[{id:'g1',name:'Test group',creativeId:'creative1'}]}
 const p=await makePlan(s,input,{geo:{},lang:{}},{id:'111',name:'Existing',status:'ENABLED',app:pkg})
 assert.equal(p.operations.length,2);assert.equal(p.operations[0].adGroupOperation.create.status,'PAUSED');assert.equal(p.operations[0].adGroupOperation.create.campaign,'customers/'+cid+'/campaigns/111')
 assert.equal(p.summary.campaigns[0].budget,'Unchanged');assert(!p.operations.some(x=>x.campaignOperation||x.campaignBudgetOperation))
})
test('malformed mutation success response is not treated as created',()=>{assert.throws(()=>receipts({},[{kind:'campaign',name:'A'}]));assert.deepEqual(receipts({mutateOperationResponses:[{campaignResult:{resourceName:'customers/1234567890/campaigns/123'}}]},[{kind:'campaign',name:'A'}]),[{kind:'campaign',name:'A',resourceName:'customers/1234567890/campaigns/123'}])})

test('publish blocks a creative tagged to another app for new and existing campaigns',async()=>{
 const {s,input}=fixture();s.creatives[0].appPackage='com.other.app'
 await assert.rejects(()=>makePlan(s,input,targets),/different app/)
 input.mode={kind:'groups',campaignId:'111',groups:[{id:'g1',name:'New',creativeId:'creative1'}]}
 await assert.rejects(()=>makePlan(s,input,{geo:{},lang:{}},{id:'111',name:'Existing',status:'PAUSED',app:pkg}),/different app/)
})
