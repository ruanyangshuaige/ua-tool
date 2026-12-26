import test from 'node:test'
import assert from 'node:assert/strict'
import {ADS_SCOPE,hasScope,seal,unseal,AdsReader} from '../worker/ads.ts'
const secret='a'.repeat(64),identity={user_id:'ua1',email:'one@example.com',subject:'sub1'}
test('credential ciphertext authenticated to exact user and identity',async()=>{const g={access:'secret-token',refresh:'refresh-token',expires:123};const s=await seal(secret,identity,g);assert(!s.includes('secret-token'));assert.deepEqual(await unseal(secret,identity,s),g);await assert.rejects(unseal(secret,{...identity,user_id:'ua2'},s));await assert.rejects(unseal(secret,{...identity,subject:'changed'},s));await assert.rejects(unseal('b'.repeat(64),identity,s));assert.notEqual(s,await seal(secret,identity,g))})
test('scope requires actual Google Ads grant',()=>{assert(hasScope('openid email '+ADS_SCOPE));assert(!hasScope('openid email'));assert(!hasScope(ADS_SCOPE+'.fake'))})
const direct='1234567890',manager='2222222222',child='3333333333',foreign='9999999999'
function fixture(allowed=true){const calls:any[]=[];const fetcher=async(url:any,init:any)=>{const path=new URL(url).pathname;const q=init.body?JSON.parse(init.body).query:'';calls.push({path,q,method:init.method,headers:init.headers});assert.equal(init.headers.Authorization,'Bearer ua-specific');assert(!path.includes('mutate'));assert(!init.headers['developer-token']);let result:any={}
 if(path.endsWith(':listAccessibleCustomers'))result={resourceNames:['customers/'+direct,'customers/'+manager]}
 else if(q.includes('FROM customer_client')){assert.equal(init.headers['login-customer-id'],manager);result={results:[{customerClient:{id:child,descriptiveName:'Child',manager:false}},{customerClient:{id:direct,descriptiveName:'Duplicate direct'}}]}}
 else if(q.includes('FROM conversion_action')){assert.equal(path,'/v26/customers/'+child+'/googleAds:search');assert.equal(init.headers['login-customer-id'],manager);result={results:[{conversionAction:{id:'7',name:'IAA',appId:'com.example',status:'ENABLED',type:'FIREBASE_ANDROID_CUSTOM',firebaseSettings:{eventName:'ad_impression'},primaryForGoal:true,valueSettings:{alwaysUseDefaultValue:false,defaultValue:0},ownerCustomer:'customers/'+manager}}]}}
 else if(q.includes('FROM customer LIMIT')){const id=path.split('/')[3];if(id===manager&&!allowed)return new Response('{}',{status:403});result={results:[{customer:{id,descriptiveName:id===manager?'MCC':'Direct',manager:id===manager}}]}}
 else throw Error('Unexpected request')
 return Response.json(result)
 };return {reader:new AdsReader('ua-specific',undefined,fetcher as typeof fetch),calls}}
test('lists direct and MCC accounts, prefers direct path, read-only fixed endpoints',async()=>{const {reader,calls}=fixture();const r=await reader.accounts();assert.equal(r.accounts.length,3);assert.equal(r.accounts.find(x=>x.id===direct)?.via,'');assert.equal(r.accounts.find(x=>x.id===child)?.via,manager);assert.equal(calls[0].method,'GET');assert(calls.slice(1).every(x=>x.method==='POST'&&x.path.endsWith('googleAds:search')))})
test('shared conversion details retrieved using verified manager path',async()=>{const {reader}=fixture();const r=await reader.conversions(child);assert.equal(r.conversions[0].event,'ad_impression');assert.equal(r.conversions[0].owner,'customers/'+manager);assert.equal(r.conversions[0].alwaysDefault,false)})
test('foreign or revoked account cannot reach conversion endpoint',async()=>{for(const [id,allowed] of [[foreign,true],[child,false]] as const){const {reader,calls}=fixture(allowed);await assert.rejects(reader.conversions(id),/could not be verified/);assert(!calls.some(c=>c.q.includes('FROM conversion_action')))}})
test('invalid customer IDs rejected before network call',async()=>{const {reader,calls}=fixture();await assert.rejects(reader.conversions('../mutate'));assert.equal(calls.length,0)})
test('live builder verifies specific MCC child and reads real app IDs; no mutation',async()=>{
 const calls:string[]=[]
 const transport=async(url:any,init:any)=>{
  const path=new URL(url).pathname,q=init.body?JSON.parse(init.body).query:''
  calls.push(path+' '+q)
  if(path.endsWith('listAccessibleCustomers'))return Response.json({resourceNames:['customers/'+manager]})
  if(q.includes('FROM customer_client WHERE')){assert(q.includes('customer_client.id = '+child));assert.equal(init.headers['login-customer-id'],manager);return Response.json({results:[{customerClient:{id:child,manager:false,descriptiveName:'Child',status:'ENABLED'}}]})}
  if(q.includes('FROM conversion_action')){assert.equal(init.headers['login-customer-id'],manager);return Response.json({results:[]})}
  if(q.includes('FROM campaign WHERE')){assert.equal(init.headers['login-customer-id'],manager);return Response.json({results:[{campaign:{appCampaignSetting:{appId:'com.example.app',appStore:'GOOGLE_APP_STORE'}}}]})}
  throw Error('Unexpected query')
 }
 const r=await new AdsReader('ua-specific',undefined,transport as typeof fetch).conversions(child,true)
 assert.deepEqual(r.appIds,['com.example.app']);assert.equal(r.account.id,child);assert.equal(r.account.via,manager);assert(calls.every(c=>!c.includes('mutate')))
})
