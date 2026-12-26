import test from 'node:test'
import assert from 'node:assert/strict'
import {initialState,newCampaign,newGroup,validateCampaigns} from '../src/model.ts'
import {creativesForPackage,defaultCreative,creativeAssignmentError,creativeMatrix,groupsForCreatives,assignmentGroupCount,type CreativeAssignment} from '../src/creative-plan.ts'
const s=initialState(),pkg=s.apps[0].packageName
const creative=(id:string,name:string,appPackage?:string)=>({...s.creatives[0],id,name,appPackage})
const list=[creative('a','Romance',pkg),creative('b','Revenge',pkg),creative('c','Romance',pkg),creative('other','IPTV different','com.other.app'),creative('old','Legacy')]
const base=newCampaign({groups:[newGroup('a')]})
const settings:CreativeAssignment={mode:'same',shared:'a',byMarket:{us:'a',tier1:'b'},multiple:['a','b','c'],groups:3}
test('app package filtering preserves explicit legacy sets without defaulting to them',()=>{
 assert.deepEqual(new Set(creativesForPackage(list,pkg).map(c=>c.id)),new Set(['a','b','c','old']))
 assert.equal(defaultCreative(list,pkg),'')
 assert.equal(defaultCreative([list[0],list[4]],pkg),'a')
 assert.equal(defaultCreative([list[4]],pkg),'')
 assert.match(creativeAssignmentError({...settings,shared:'other'},['us'],list,pkg),/Choose a creative/)
})
test('same creative applied to every group across 6 campaigns',()=>{
 const out=creativeMatrix(base,['us','tier1'],['0.1','0.2','0.3'],settings,list,pkg)
 assert.equal(out.length,6);assert.equal(out.flatMap(c=>c.groups).length,18)
 assert(out.every(c=>c.groups.every(g=>g.creativeId==='a'&&g.status==='Paused')))
})
test('market mapping retained across bids with complete mapping required',()=>{
 const a={...settings,mode:'market'} as const
 const out=creativeMatrix(base,['us','tier1'],['0.1','0.2'],a,list,pkg)
 assert(out.every(c=>c.groups.every(g=>g.creativeId===a.byMarket[c.market as keyof typeof a.byMarket])))
 assert.throws(()=>creativeMatrix(base,['us','ww'],['0.1'],a,list,pkg),/every selected market/)
})
test('multiple creative sets generate one uniquely named paused group per set with fresh IDs',()=>{
 const a={...settings,mode:'multiple'} as const;assert.equal(assignmentGroupCount(a),3)
 const out=creativeMatrix(base,['us','tier1'],['0.1','0.2','0.3'],a,list,pkg)
 const groups=out.flatMap(c=>c.groups)
 assert.equal(groups.length,18);assert.equal(new Set(groups.map(g=>g.id)).size,18)
 for(const c of out){assert.deepEqual(c.groups.map(g=>g.creativeId),['a','b','c']);assert.equal(new Set(c.groups.map(g=>g.name)).size,3);assert(c.groups.every(g=>g.name.includes('·')&&g.status==='Paused'))}
 assert.throws(()=>creativeMatrix(base,['us'],['0.1'],{...a,multiple:['a','other']},list,pkg),/compatible/)
 const added=groupsForCreatives(['a','a'],list,out[0].groups)
 assert.equal(new Set([...out[0].groups,...added].map(g=>g.name.toLowerCase())).size,5)
})
test('no-target matrix still creates one campaign per market',()=>{
 const out=creativeMatrix({...base,targetEnabled:false},['us','tier1'],['0.1','0.2'],{...settings,mode:'multiple'},list,pkg)
 assert.equal(out.length,2);assert(out.every(c=>c.bid===''&&c.groups.length===3))
})
test('campaign validation rejects a creative assigned to another app, but allows legacy',()=>{
 const state={...s,creatives:list,campaigns:[]},wrong=newCampaign({groups:[newGroup('other')]})
 assert.match((validateCampaigns([wrong],state)[wrong.id]||[]).join(' '),/different app/)
 const old={...wrong,groups:[newGroup('old')]}
 assert(!((validateCampaigns([old],state)[old.id]||[]).join(' ').includes('different app')))
})
