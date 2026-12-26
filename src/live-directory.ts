import {useEffect,useRef,useState} from 'react'
import type {Account} from './ads-types'
import {chooseAccount,validPreference,type LivePreference} from './live-preferences'
type Directory={accounts:Account[];warnings:string[];configured:boolean;connected:boolean;busy:boolean;error:string}
const initial:Directory={accounts:[],warnings:[],configured:false,connected:false,busy:true,error:''}
async function call<T>(path:string,body?:object,signal?:AbortSignal):Promise<T>{
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const v=await r.json();if(!r.ok)throw Error(v.error||'Request failed');return v
}
export function useLiveDirectory(){
 const [directory,setDirectory]=useState(initial),[id,setId]=useState(''),[preferences,setPreferences]=useState<LivePreference[]>([]),[prefError,setPrefError]=useState('')
 const prefs=useRef<LivePreference[]>([]),abort=useRef<AbortController|null>(null),queue=useRef(Promise.resolve()),active=useRef(true)
 const refresh=async(preferredId?:string)=>{
  abort.current?.abort();const ctrl=new AbortController();abort.current=ctrl
  setDirectory(d=>({...d,busy:true,error:''}))
  try{
   const status=await call<{configured:boolean;connected:boolean}>('/api/ads/status',undefined,ctrl.signal)
   if(ctrl.signal.aborted)return
   if(!status.connected){setDirectory({...initial,...status,busy:false});setId('');return}
   const [a,p]=await Promise.all([call<{accounts:Account[];warnings:string[]}>('/api/ads/accounts',{},ctrl.signal),call<{preferences:LivePreference[]}>('/api/live/preferences',undefined,ctrl.signal).catch(()=>null)])
   if(ctrl.signal.aborted)return
   if(p){prefs.current=p.preferences.filter(validPreference);setPreferences(prefs.current);setPrefError('')}else setPrefError('Could not load saved preferences. Check connection and D1 migration 0004.')
   setDirectory({...status,...a,busy:false,error:''})
   setId(old=>chooseAccount(a.accounts,prefs.current,preferredId||old))
  }catch(e){if(!ctrl.signal.aborted)setDirectory(d=>({...d,busy:false,error:(e as Error).message}))}
 }
 const remember=(p:LivePreference)=>{
  if(!validPreference(p))return
  if(JSON.stringify(prefs.current[0])===JSON.stringify(p))return
  prefs.current=[p,...prefs.current.filter(x=>x.customerId!==p.customerId)];setPreferences(prefs.current)
  queue.current=queue.current.catch(()=>{}).then(async()=>{if(!active.current)return;try{await call('/api/live/preferences',p);if(active.current)setPrefError('')}catch(e){if(active.current)setPrefError('Could not save last selection: '+(e as Error).message)}})
 }
 useEffect(()=>{active.current=true;void refresh();return()=>{active.current=false;abort.current?.abort()}},[])
 return {directory,id,setId,refresh,preferences,remember,prefError}
}
