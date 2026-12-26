import {useEffect,useRef,useState} from 'react'
import {initialState,migrateAccountGrants,type State} from './model'
import {emptyState,diff,applyChanges,type Snapshot} from './sync-model'
// The local-only demo is compiled separately. Production build cannot use mock authentication.
export const LOCAL_DEMO=import.meta.env.MODE==='local-demo'&&import.meta.env.VITE_LOCAL_DEMO==='1'&&['localhost','127.0.0.1'].includes(location.hostname)
const STORAGE='ua-tool-iaa-v12-state'
function loadDemo(){try{const raw=localStorage.getItem(STORAGE);return raw?migrateAccountGrants(JSON.parse(raw)):initialState()}catch{return initialState()}}
class ApiError extends Error{constructor(message:string,public status:number){super(message)}}
async function call<T>(path:string,body?:unknown):Promise<T>{
 const res=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
 if(!res.headers.get('Content-Type')?.includes('application/json'))throw new ApiError('Backend unavailable. Deploy Worker and D1, not static files.',503)
 const v=await res.json()
 if(!res.ok)throw new ApiError(v.error||'Request failed',res.status)
 return v
}
export function useWorkspace(){
 const [s,render]=useState<State>(()=>LOCAL_DEMO?loadDemo():emptyState())
 const [session,setSession]=useState(()=>LOCAL_DEMO?(localStorage.getItem('ua-tool-iaa-v12-session')||''):'')
 const [refreshing,setRefreshing]=useState(false)
 const [loading,setLoading]=useState(!LOCAL_DEMO),[error,setError]=useState(''),[saveState,setSaveState]=useState('Synced to D1')
 const current=useRef(s),base=useRef<Snapshot|null>(null),timer=useRef<number|undefined>(undefined),busy=useRef(false),dirty=useRef(false),paused=useRef(false),active=useRef(true),blocked=useRef(false)
 const renderState=(state:State)=>{current.current=state;render(state)}
 const install=(snap:Snapshot)=>{base.current=snap;dirty.current=false;renderState(snap.state);setSession(snap.userId);setSaveState('Synced to D1')}
 const clear=()=>{window.clearTimeout(timer.current);base.current=null;dirty.current=false;renderState(emptyState());setSession('');setSaveState('Not signed in')}
 const handleError=(e:unknown)=>{const msg=e instanceof Error?e.message:'Connection failed';setError(msg);if(e instanceof ApiError&&(e.status===401||e.status===403&&(msg==='Access revoked'||msg.startsWith('Identity changed'))))clear();setSaveState('Not saved')}
 const refresh=async(force=false)=>{
  if(force&&busy.current){setError('Wait for the current request to finish.');return}if(LOCAL_DEMO||busy.current||(!force&&(dirty.current||paused.current||blocked.current)))return
  busy.current=true;setRefreshing(true)
  try{const snap=await call<Snapshot>('/api/workspace');if(force||!dirty.current){install(snap);if(force){blocked.current=false;setError('')}}}catch(e){if(e instanceof ApiError&&e.status===401){clear();setError('')}else handleError(e)}finally{busy.current=false;setRefreshing(false);setLoading(false);if(dirty.current&&!blocked.current)schedule()}
 }
 const schedule=()=>{window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>void flush(),500)}
 const flush=async()=>{
  if(LOCAL_DEMO||busy.current||!base.current||blocked.current)return
  const initial=base.current,sent=current.current,changes=diff(initial.state,sent)
  if(!changes.length){dirty.current=false;setSaveState('Synced to D1');return}
  busy.current=true;setSaveState('Saving to D1…')
  try{
   const snap=await call<Snapshot>('/api/workspace',{revision:initial.revision,changes})
   const pending=diff(sent,current.current)
   base.current=snap;renderState(applyChanges(snap.state,pending));setSession(snap.userId);dirty.current=pending.length>0
   setSaveState(dirty.current?'Changes pending':'Synced to D1');setError('')
  }catch(e){
   blocked.current=true;handleError(e)
   setError((e instanceof Error?e.message:'Save failed')+' — edits are not saved. Use Refresh workspace to discard unsaved changes and load the latest shared data.')
  }finally{busy.current=false;if(dirty.current&&!blocked.current)schedule()}
 }
 const setS=(fn:State|((p:State)=>State))=>{
  if(!LOCAL_DEMO&&(!base.current||blocked.current)){setError('Workspace not ready or save blocked. Refresh before editing.');return}
  const next=typeof fn==='function'?fn(current.current):fn
  renderState(next)
  if(LOCAL_DEMO){try{localStorage.setItem(STORAGE,JSON.stringify(next))}catch{setError('Local storage full')}return}
  dirty.current=true;setSaveState('Changes pending');schedule()
 }
 const sync=async()=>{if(LOCAL_DEMO)return;await flush();if(busy.current||dirty.current||blocked.current){setError('Wait for saved changes or refresh before syncing.');return}busy.current=true;setRefreshing(true);try{install(await call<Snapshot>('/api/sync-accounts',{}));setError('')}catch(e){handleError(e)}finally{busy.current=false;setRefreshing(false)}}
 const logout=async()=>{if(LOCAL_DEMO){setSession('');localStorage.removeItem('ua-tool-iaa-v12-session');return}await flush();if(dirty.current&&!window.confirm('Unsaved changes will be discarded. Sign out?'))return;if(busy.current){setError('Wait for the current request to finish.');return}try{await call('/api/auth/logout',{});clear();blocked.current=false;setError('')}catch(e){handleError(e)}}
 useEffect(()=>{if(LOCAL_DEMO)return;active.current=true;void refresh(true);const interval=window.setInterval(()=>void refresh(),30000),focus=()=>void refresh(),unload=(e:BeforeUnloadEvent)=>{if(dirty.current){e.preventDefault();e.returnValue=''}}
 window.addEventListener('focus',focus);window.addEventListener('beforeunload',unload);return()=>{active.current=false;window.clearInterval(interval);window.clearTimeout(timer.current);window.removeEventListener('focus',focus);window.removeEventListener('beforeunload',unload)}},[])
 useEffect(()=>{if(LOCAL_DEMO)localStorage.setItem('ua-tool-iaa-v12-session',session)},[session])
 return {s,setS,session,setSession,loading,refreshing,error,saveState,refresh:()=>refresh(true),sync,logout,paused}
}
