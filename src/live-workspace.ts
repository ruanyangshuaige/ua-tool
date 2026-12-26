import {useEffect,useRef,useState} from 'react'
import type {State} from './model'
import {emptyState,diff,applyChanges,type Snapshot} from './sync-model'
import type {useWorkspace} from './workspace'
type Snap=Snapshot&{warnings:string[];checkedAt:number}
async function request(id:string,body:object={}):Promise<Snap>{
 const r=await fetch('/api/live/builder',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId:id,...body})})
 const v=await r.json();if(!r.ok)throw Error(v.error||'Live builder request failed');return v
}
export function useLiveWorkspace(shared:ReturnType<typeof useWorkspace>,id:string,onExit:()=>void){
 const [refreshing,setRefreshing]=useState(false)
 const [s,render]=useState<State>(emptyState),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saveState,setSaveState]=useState('Opening verified account…'),[warnings,setWarnings]=useState<string[]>([])
 const latest=useRef(s),base=useRef<Snap|null>(null),timer=useRef<number|undefined>(undefined),busy=useRef(false),blocked=useRef(false),dirty=useRef(false),active=useRef(true),paused=useRef(false)
 const install=(snap:Snap,state=snap.state)=>{base.current=snap;latest.current=state;render(state);dirty.current=diff(snap.state,state).length>0;setWarnings(snap.warnings);setSaveState(dirty.current?'Changes pending':'Private plan saved to D1')}
 const schedule=()=>{clearTimeout(timer.current);timer.current=window.setTimeout(()=>void flush(),500)}
 const flush=async():Promise<boolean>=>{
  clearTimeout(timer.current)
  if(busy.current||blocked.current||!base.current)return false
  const initial=base.current,sent=latest.current,changes=diff(initial.state,sent)
  if(!changes.length){dirty.current=false;return true}
  busy.current=true;setSaveState('Saving private plan…')
  try{const snap=await request(id,{revision:initial.revision,changes});if(!active.current)return false;const pending=diff(sent,latest.current);install(snap,applyChanges(snap.state,pending));setError('');return !dirty.current}
  catch(e){if(active.current){blocked.current=true;setError((e as Error).message+' — changes not saved. Refresh to reload the verified account.');setSaveState('Not saved')}return false}
  finally{busy.current=false;if(dirty.current&&!blocked.current&&active.current)schedule()}
 }
 const refresh=async()=>{
  if(!id){setLoading(false);setSaveState('No verified account selected');return}
  if(busy.current){setError('Wait for the current operation.');return}
  if(dirty.current&&!confirm('Discard unsaved edits and reload the verified account?'))return
  busy.current=true;setRefreshing(true);setSaveState('Refreshing account…');clearTimeout(timer.current);setLoading(!base.current);setError('');setWarnings([])
  try{const snap=await request(id);if(active.current){install(snap);blocked.current=false}}
  catch(e){if(active.current){base.current=null;latest.current=emptyState();render(latest.current);blocked.current=true;setError((e as Error).message);setSaveState('Account unavailable')}}
  finally{busy.current=false;if(active.current){setLoading(false);setRefreshing(false)}}
 }
 const setS=(fn:State|((p:State)=>State))=>{
  if(!base.current||blocked.current){setError('Refresh the live workspace before editing.');return}
  const next=typeof fn==='function'?fn(latest.current):fn
  latest.current=next;render(next);dirty.current=true;setSaveState('Changes pending');schedule()
 }
 const saveForPublish=async()=>{
  // A debounced autosave may already be running when UA presses Validate. Wait instead of making them click again.
  const until=Date.now()+30000
  while(active.current&&Date.now()<until&&!blocked.current){
   if(!busy.current&&base.current){if(await flush()&&base.current)return base.current.revision}
   await new Promise(resolve=>setTimeout(resolve,100))
  }
  throw Error('Private plan not saved. Refresh or resolve the save error before validation.')
 }
 const leave=async(action=onExit)=>{if(busy.current){setError('Wait until the current operation finishes.');return}const ok=base.current&&!blocked.current?await flush():!dirty.current;if(!ok&&dirty.current&&!confirm('Discard unsaved private plan changes?'))return;action()}
 useEffect(()=>{active.current=true;void refresh();const unload=(e:BeforeUnloadEvent)=>{if(dirty.current){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',unload);return()=>{active.current=false;clearTimeout(timer.current);window.removeEventListener('beforeunload',unload)}},[])
 // shared identity / theme / audit reflect the real signed-in workspace, not client-controlled private data.
 const actor=shared.s.users.find(u=>u.id===shared.session)
 const visible={...s,users:actor?[actor]:[],audit:shared.s.audit}
 return {...shared,s:visible,setS,loading,refreshing,error,saveState,refresh,sync:refresh,logout:()=>leave(()=>void shared.logout()),paused,warnings,leave,saveForPublish}
}
