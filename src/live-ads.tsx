import {HelpText} from './usage-help'
import {useEffect,useState} from 'react'
import {ShieldCheck,RefreshCw,ExternalLink,AlertCircle} from 'lucide-react'
import {Button} from './components/ui/button'
import type {Account,Conversion} from './ads-types'
type Status={configured:boolean;connected:boolean}
type Accounts={accounts:Account[];warnings:string[]}
type Conversions={accountId:string;conversions:Conversion[];warnings:string[]}
async function call<T>(path:string,body?:object,signal?:AbortSignal):Promise<T>{
 const r=await fetch('/api/ads/'+path,{credentials:'same-origin',cache:'no-store',signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 const v=await r.json()
 if(!r.ok)throw Error(v.error||'Request failed')
 return v
}
const fmtId=(id:string)=>id.replace(/^(\d{3})(\d{3})(\d{4})$/,'$1-$2-$3')
export function LiveAds({email,localDemo,onPlan,onDisconnected}:{email:string;localDemo:boolean;onPlan?:(id:string)=>void;onDisconnected?:()=>void}){
 const [status,setStatus]=useState<Status|null>(null),[data,setData]=useState<Accounts|null>(null),[convs,setConvs]=useState<Conversions|null>(null),[selected,setSelected]=useState(''),[err,setErr]=useState(''),[convErr,setConvErr]=useState(''),[busy,setBusy]=useState(false),[convBusy,setConvBusy]=useState(false),[refresh,setRefresh]=useState(0),[search,setSearch]=useState(''),[app,setApp]=useState(''),[conversionQuery,setConversionQuery]=useState(''),[disconnecting,setDisconnecting]=useState(false)
 useEffect(()=>{
  if(localDemo||disconnecting)return
  const abort=new AbortController()
  setBusy(true);setErr('');setData(null);setConvs(null);setSelected('')
  void (async()=>{try{const st=await call<Status>('status',undefined,abort.signal);if(abort.signal.aborted)return;setStatus(st);if(!st.connected)return;const a=await call<Accounts>('accounts',{},abort.signal);if(abort.signal.aborted)return;setData(a);setSelected(a.accounts.find(x=>!x.manager)?.id||a.accounts[0]?.id||'')}catch(e){if(!abort.signal.aborted)setErr(String((e as Error).message))}finally{if(!abort.signal.aborted)setBusy(false)}})()
  return()=>abort.abort()
 },[localDemo,refresh,disconnecting])
 useEffect(()=>{
  setConvs(null);setConvErr('');setApp('');setConversionQuery('')
  if(!selected||disconnecting){setConvBusy(false);return}
  const abort=new AbortController();setConvBusy(true)
  void call<Conversions>('conversions',{customerId:selected},abort.signal).then(v=>{if(!abort.signal.aborted){setConvs(v);const ids=[...new Set(v.conversions.map(c=>c.appId).filter(Boolean))];if(ids.length===1)setApp(ids[0])}}).catch(e=>{if(!abort.signal.aborted)setConvErr(e.message)}).finally(()=>{if(!abort.signal.aborted)setConvBusy(false)})
  return()=>abort.abort()
 },[selected,disconnecting,refresh])
 const disconnect=async()=>{if(!confirm('Disconnect Google Ads for '+email+'?'))return;setDisconnecting(true);setData(null);setSelected('');setConvs(null);try{await call('disconnect',{});setStatus({configured:true,connected:false});onDisconnected?.()}catch(e){setErr((e as Error).message)}finally{setDisconnecting(false)}}
 const filtered=data?.accounts.filter(a=>(a.name+' '+a.id+' '+fmtId(a.id)).toLowerCase().includes(search.toLowerCase()))||[]
 const current=data?.accounts.find(a=>a.id===selected)
 const apps=[...new Set((convs?.conversions||[]).map(c=>c.appId).filter(Boolean))].sort()
 const visible=(convs?.conversions||[]).filter(c=>(!app||c.appId===app)&&(c.name+' '+c.event+' '+c.type+' '+c.id).toLowerCase().includes(conversionQuery.toLowerCase()))
 const installs=app?(convs?.conversions||[]).filter(c=>c.appId===app).filter(c=>c.status==='ENABLED'&&c.type==='GOOGLE_PLAY_DOWNLOAD'):[]
 const roas=app?(convs?.conversions||[]).filter(c=>c.appId===app).filter(c=>c.status==='ENABLED'&&c.primary&&c.event.toLowerCase()==='ad_impression'&&c.alwaysDefault===false):[]
 return <div className="live-ads"><div className="notice"><ShieldCheck size={20}/><div><strong>Live account data · Read only</strong><p>Signed in as {email}. This view only reads Google Ads. Use Campaign Builder to validate and optionally create paused campaigns/ad groups. Conversion actions remain read-only.</p></div></div>
 {localDemo?<div className="panel"><h2>Google Ads requires the deployed Worker</h2><p>Local mock mode does not connect to Google. Deploy V1.5 and configure OAuth to test live sync.</p></div>:<>
 <div className="panel"><div className="section-top"><div><h2>Google Ads connection</h2><p>{status?.connected?'Connected to your Google identity':status?.configured?'Not connected':'API setup required'}</p></div><div className="actions">{status?.connected&&<Button variant="outline" loading={disconnecting} loadingText="Disconnecting…" onClick={disconnect}>Disconnect</Button>}{status?.configured&&<a className="live-link" href="/api/auth/start?ads=consent">{status.connected?'Reconnect':'Connect Google Ads'} <ExternalLink size={14}/></a>}<Button loading={busy} loadingText="Syncing…" disabled={disconnecting} onClick={()=>setRefresh(x=>x+1)}><RefreshCw size={15}/> {busy?'Syncing…':'Sync now'}</Button></div></div>
 {err&&<div className="notice warning" role="alert"><AlertCircle size={18}/>{err}</div>}{status&&!status.configured&&<p className="muted">Ask the admin to enable Google Ads API and configure the encryption key in Cloudflare. Your existing workspace is still available.</p>}</div>
 {data&&<><div className="panel"><div className="section-top"><div><h2>My Google Ads accounts ({data.accounts.length})</h2><p>Direct sharing and accessible manager-account hierarchy.</p></div><input aria-label="Search live accounts" placeholder="Search account name or ID" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 {data.warnings.map((w,i)=><p key={i} className="notice warning">{w}</p>)}
 {!data.accounts.length?<p>No accessible Google Ads accounts were returned. Check Google Ads sharing and API access.</p>:<div className="live-scroll"><table><thead><tr><th>Account</th><th>Customer ID</th><th>Currency</th><th>Status</th><th>Access</th></tr></thead><tbody>{filtered.map(a=><tr key={a.id} className={a.id===selected?'live-selected':''}><td><button className="live-account" onClick={()=>setSelected(a.id)} aria-pressed={a.id===selected}>{a.name}</button>{a.manager&&<small>Manager account</small>}</td><td>{fmtId(a.id)}</td><td>{a.currency||'—'}</td><td>{a.status}</td><td>{a.via?'MCC '+fmtId(a.via):'Direct'}</td></tr>)}</tbody></table></div>}</div>
 {current&&<div className="panel"><div className="section-top"><div><h2>Conversion actions</h2><p>{current.name} · {fmtId(current.id)} · {convs?convs.conversions.length+' actions':'Loading…'}</p></div><select aria-label="Select account for conversions" value={selected} onChange={e=>setSelected(e.target.value)}>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name} ({fmtId(a.id)})</option>)}</select></div>
 {onPlan&&<div className="actions" style={{marginBottom:12}}><Button disabled={current.manager||current.status!=='ENABLED'||convBusy||!convs} onClick={()=>onPlan(current.id)}>Plan campaigns with this account</Button>{current.manager&&<small>Choose a client advertiser account, not a manager account.</small>}</div>}{convBusy&&<p role="status">Reading conversion actions…</p>}{convErr&&<p className="notice warning" role="alert">{convErr}</p>}{convs?.warnings.map((w,i)=><p key={i} className="notice warning">{w}</p>)}
 {convs&&<><div className="live-filters"><label>App ID<HelpText>Chọn package của app để chỉ xem hành động chuyển đổi liên quan.</HelpText><select aria-label="Filter app ID" value={app} onChange={e=>setApp(e.target.value)}><option value="">All applications</option>{apps.map(a=><option key={a}>{a}</option>)}</select></label><label>Find conversion<HelpText>Tìm theo tên, sự kiện hoặc loại chuyển đổi rồi kiểm tra nguồn và trạng thái.</HelpText><input aria-label="Search conversion" placeholder="Name, event or type" value={conversionQuery} onChange={e=>setConversionQuery(e.target.value)}/></label></div>
 {app&&<div className="live-suggestions"><div><strong>CPI · Install candidate</strong><p>{installs.map(c=>c.name).join(', ')||'No matching enabled Google Play install action.'}</p></div><div><strong>ROAS · IAA candidate</strong><p>{roas.map(c=>c.name).join(', ')||'No confirmed primary ad_impression action using event value.'}</p></div><small>Suggestions only. Confirm campaign eligibility and actual event values in Google Ads.</small></div>}
 <div className="live-scroll"><table><thead><tr><th>Conversion action</th><th>App / event</th><th>Status</th><th>Type / goal</th><th>Value</th><th>Owner</th></tr></thead><tbody>{visible.map(c=><tr key={c.id}><td><strong>{c.name}</strong><small>ID {c.id}</small></td><td>{c.appId||'—'}<small>{c.event||'—'}</small></td><td>{c.status}</td><td>{c.type}<small>{c.category} · {c.primary?'Primary':'Secondary / not primary'}</small></td><td>{c.alwaysDefault===true?'Default only':c.alwaysDefault===false?'Event value / fallback':'Unknown'}<small>{c.defaultValue!==null?'Default: '+c.defaultValue:''}</small></td><td>{c.owner.replace('customers/','')||'—'}</td></tr>)}</tbody></table>{!visible.length&&<p className="muted">No matching conversion actions.</p>}</div></>}
 </div>}</>}
 </>}</div>
}
