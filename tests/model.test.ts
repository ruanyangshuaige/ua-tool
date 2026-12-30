import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initialState,newCampaign,newGroup,campaignName,matrix,validateCampaigns,youtubeId,validateCreative,cloneCampaign,autoBidding,conversionChoices,validateBidding} from '../src/model.ts'
test('exact CPI and ROAS naming',()=>{const s=initialState();assert.equal(campaignName(newCampaign({date:'2026-12-24',bid:'0.2'}),s),'APP76_IPTV_US_CPI_0.2_24122026');assert.equal(campaignName(newCampaign({date:'2026-12-24',market:'tier1',type:'Roas',bid:'70'}),s),'APP76_IPTV_Tier1_Roas_70_24122026')})
test('matrix produces unique groups and campaign IDs, shared campaign budgets',()=>{const rows=matrix(newCampaign(),['us','tier1'],['0.1','0.2','0.3'],3);assert.equal(rows.length,6);assert.equal(rows.flatMap(r=>r.groups).length,18);assert.equal(new Set(rows.map(r=>r.id)).size,6);assert.equal(new Set(rows.flatMap(r=>r.groups.map(g=>g.id))).size,18);assert.equal(rows.reduce((n,c)=>n+Number(c.budget),0),300)})
test('sample configuration validates and duplicates are rejected',()=>{const s=initialState();assert.deepEqual(validateCampaigns(s.draft,s),{});const a=cloneCampaign(s.draft[0]);assert.match(validateCampaigns([...s.draft,a],s)[a.id].join(' '),/already exists/)})
test('zero budget, missing groups and invalid conversion rejected',()=>{const s=initialState();const c=newCampaign({budget:'0',groups:[],installConversion:'missing'});assert.equal(validateCampaigns([c],s)[c.id].length,3)})
test('ROAS value required and ad group names unique',()=>{const s=initialState();const g=newGroup();const c=newCampaign({type:'Roas',bid:'70',groups:[g,{...g,id:'second'}]});const e=validateCampaigns([c],s)[c.id];assert.ok(e.some(x=>x.includes('value-based')));assert.ok(e.some(x=>x.includes('unique')))})
test('YouTube parse supports watch, shorts, youtu.be and rejects spoofed host',()=>{const id='abcdefghijk';for(const u of ['https://www.youtube.com/watch?v='+id,'https://youtu.be/'+id,'https://youtube.com/shorts/'+id])assert.equal(youtubeId(u),id);assert.equal(youtubeId('https://youtube.com.evil.test/watch?v='+id),null);assert.equal(youtubeId('https://youtu.be/abc'),null)})
test('creative limits enforce headlines, descriptions and duplicate videos',()=>{const s=initialState(),c=s.creatives[0];assert.deepEqual(validateCreative(c),[]);assert.ok(validateCreative({...c,headlines:'too few',descriptions:'',videos:'https://youtu.be/abcdefghijk\nhttps://www.youtube.com/watch?v=abcdefghijk'}).length>=3)})

test('IAA CPI chooses Google Play install only and ROAS selects separate ad revenue action',()=>{const s=initialState();assert.deepEqual(autoBidding(s.conversions,'account1','app76','CPI'),{installConversion:'conv-install',inAppConversions:[]});assert.deepEqual(autoBidding(s.conversions,'account1','app76','Roas'),{installConversion:'conv-install',inAppConversions:['conv-roas']});assert.deepEqual(autoBidding(s.conversions,'account1','app71','Roas'),{installConversion:'conv-71-install',inAppConversions:['conv-71-roas']})})
test('missing ad revenue never falls back to another account or purchase',()=>{const s=initialState();s.conversions.push({...s.conversions[1],id:'purchase',account:'account2',event:'purchase'});assert.deepEqual(autoBidding(s.conversions,'account2','app76','Roas'),{installConversion:'conv-a2-install',inAppConversions:[]});assert.equal(autoBidding(s.conversions,'account2','app71','CPI').installConversion,'');assert.ok(validateBidding(newCampaign({account:'account2',type:'Roas',installConversion:'conv-install',inAppConversions:['conv-roas']}),s.conversions).length===2)})
test('CPI cannot optimize revenue action; eligible options exclude installs and first_open',()=>{const s=initialState();s.conversions.push({...s.conversions[1],id:'first',event:'first_open'});assert.ok(validateBidding(newCampaign({inAppConversions:['conv-roas']}),s.conversions).some(x=>x.includes('must not')));assert.deepEqual(conversionChoices(s.conversions,'account1','app76').actions.map(x=>x.id),['conv-roas'])})
test('target optional: names remain explicit, matrix creates one camp per market and validation accepts no target',()=>{const s=initialState();const c=newCampaign({targetEnabled:false,bid:'',date:'2026-12-24'});assert.equal(campaignName(c,s),'APP76_IPTV_US_CPI_NoTarget_24122026');assert.deepEqual(validateCampaigns([c],s),{});assert.equal(matrix(c,['us','tier1'],['0.2','0.3'],2).length,2)})
test('ROAS requires dynamic ad impression value, preserves both selections on clone and matrix',()=>{const s=initialState();const c=newCampaign({type:'Roas',bid:'73',...autoBidding(s.conversions,'account1','app76','Roas')});assert.deepEqual(validateCampaigns([c],s),{});assert.deepEqual(cloneCampaign(c).inAppConversions,['conv-roas']);assert.ok(matrix(c,['us'],['73','75'],2).every(x=>x.installConversion==='conv-install'&&x.inAppConversions[0]==='conv-roas'));s.conversions[1].value='Fixed';assert.ok(validateBidding(c,s.conversions).length);assert.equal(autoBidding(s.conversions,'account1','app76','Roas').inAppConversions.length,0)})

import {accessibleAccounts,migrateAccountGrants,findDemoUser} from '../src/model.ts'
test('mock directory resolves normalized emails and never confers Ads access through workspace Admin role',()=>{const s=initialState();assert.deepEqual(accessibleAccounts(s,' LINH@DEMO.LOCAL ').map(a=>a.id),['account1']);assert.equal(accessibleAccounts(s,'minh@demo.local').length,2);s.accounts[0].sharedEmails='linh@demo.local';s.accounts[1].sharedEmails='minh@demo.local';assert.equal(accessibleAccounts(s,'admin@demo.local').length,0);assert.equal(accessibleAccounts(s,'unknown@demo.local').length,0);s.users[2].active=false;assert.equal(accessibleAccounts(s,'linh@demo.local').length,0)})
test('legacy grant migration preserves prior permissions once and explicit empty grants never fall back to IDs',()=>{const s=initialState();for(const a of s.accounts){delete a.sharedEmails;delete a.customerId}const migrated=migrateAccountGrants(s);assert.equal(accessibleAccounts(migrated,'admin@demo.local').length,2);assert.equal(accessibleAccounts(migrated,'linh@demo.local').length,1);migrated.accounts[0].sharedEmails='';assert.equal(accessibleAccounts(migrateAccountGrants(migrated),'linh@demo.local').length,0);assert.equal(findDemoUser(migrated,' MINH@DEMO.LOCAL ')?.id,'ua1')})
import {uniqueCampaignNames,resolveDraftNames} from '../src/model.ts'
test('campaign numbering reserves requested names, fills holes and keeps original drafts',()=>{
 const s=initialState(),rows=['A','A','A (2)','B'].map(nameOverride=>newCampaign({nameOverride}))
 const allocated=uniqueCampaignNames(rows,s,['a','A (4)'])
 assert.deepEqual(allocated.map(c=>campaignName(c,s)),['A (3)','A (5)','A (2)','B'])
 assert.equal(rows[0].nameOverride,'A')
 assert.equal(uniqueCampaignNames([newCampaign({nameOverride:'A (2)'})],s,['A','A (2)'])[0].nameOverride,'A (3)')
 const long='a'.repeat(250)+'🚀abc'
 const result=uniqueCampaignNames([newCampaign({nameOverride:long})],s,[long])[0].nameOverride
 assert.equal(result,'a'.repeat(250)+' (2)')
})
test('same name allowed in different accounts, automatic names remain dynamic',()=>{
 const s=initialState(),one=newCampaign({nameOverride:'A',account:'a'}),two=newCampaign({nameOverride:'A',account:'b'})
 const draft=resolveDraftNames([one,two,cloneCampaign(one)],{...s,campaigns:[]})
 assert.deepEqual(draft.map(c=>c.nameOverride),['A','A','A (2)'])
 const auto=newCampaign({nameOverride:''})
 assert.equal(uniqueCampaignNames([auto],s)[0].nameOverride,'')
})
