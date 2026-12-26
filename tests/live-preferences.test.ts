import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chooseAccount,defaultPreference,appSuggestion,validPreference} from '../src/live-preferences.ts'
const a=(id:string,status='ENABLED',manager=false)=>({id,name:id,manager,currency:'USD',timeZone:'Asia/Bangkok',status,via:''})
test('live account selection prefers last verified account, refuses manager or inaccessible IDs',()=>{
 const accounts=[a('1111111111','ENABLED',true),a('2222222222'),a('3333333333'),a('4444444444','CANCELED')]
 assert.equal(chooseAccount(accounts,[defaultPreference('3333333333')]),'3333333333')
 assert.equal(chooseAccount(accounts,[defaultPreference('4444444444'),defaultPreference('9999999999')]),'2222222222')
 assert.equal(chooseAccount(accounts,[defaultPreference('3333333333')],'2222222222'),'2222222222')
 assert.equal(chooseAccount([accounts[0]],[]),'')
})
test('IAA app naming suggestion is readable and safe for single app only',()=>{
 const result=appSuggestion('[DTech] APP78 ReelTales: Short Movies','ReelTales: Short Movies (Android) installs 2026-11-12T09:50:46.148','com.shortmovie.playreel.mini',true)
 assert.deepEqual(result,{displayName:'ReelTales: Short Movies',suggestedCode:'APP78',suggestedName:'ReelTales'})
 assert.equal(appSuggestion('[DTech] APP78 ReelTales: Short Movies','Other (Android) installs','com.other.app',false).suggestedCode,'')
})
test('preferences reject forged or invalid values',()=>{
 const p=defaultPreference('1234567890');assert(validPreference(p));assert(!validPreference({...p,customerId:'demo'}));assert(!validPreference({...p,roasBid:'NaN'}));assert(!validPreference({...p,cpiBid:'0'}))
})

test('quick preferences are backward compatible and reject invalid budget/count',()=>{const p=defaultPreference('1234567890'),quick={market:'us',creative:'creative1',budget:'5',groups:'2',language:'English'};assert(validPreference({...p,quick}));assert(!validPreference({...p,quick:{...quick,budget:'-5'}}));assert(!validPreference({...p,quick:{...quick,groups:'51'}}));assert(!validPreference({...p,quick:{...quick,creative:''}}));assert(validPreference(p))})
