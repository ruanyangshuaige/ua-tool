import {useEffect,useState,type ReactNode} from 'react'
import {Bell,RefreshCw,Send,ShieldCheck,AlertTriangle,CheckCircle2} from 'lucide-react'
import {Button} from './components/ui/button'
import {ALERT_APP_LIMIT,alertPackages,ALERT_INTERVAL_MINUTES,alertDefaults,RULES,RULE_LABEL,validSettings,type AlertStatus,type AlertSettings,type AlertAppScope,type RuleKey,type Evaluation} from './alerts-model'
import type {State} from './model'

type Preview={matches:Evaluation[];warnings:string[];campaignCount:number;day:string;currency:string;timeZone:string;checkedAt:number}
const date=(n:number|null)=>n?new Date(n).toLocaleString():'—'
async function request<T>(path:string,body?:unknown):Promise<T>{
 const r=await fetch('/api/live/alerts/'+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await r.json()
 if(!r.ok)throw new Error(data.error||data.message||'Request failed ('+r.status+').')
 return data
}
const descriptions:Record<RuleKey,string>={
 cpiBudget:'Báo khi chi tiêu của campaign CPI lớn hơn ngân sách ngày riêng đang đặt.',
 roasBudget:'Báo khi cả hai điều kiện đúng: chi tiêu vượt ngân sách ngày riêng và ROAS thực tế thấp hơn target hiện tại.',
 zeroInstalls:'Báo khi chi đến ngưỡng X mà Google Ads vẫn ghi nhận 0 chuyển đổi loại Download. Áp dụng cho các campaign Android đang bật.',
 doubleBudget:'Khi ROAS thực tế đạt từ 120% (1,2×) và campaign có ngân sách ngày riêng, gợi ý mức 2× để UA cân nhắc.',
}
const Field=({label,children,help}:{label:string;children:ReactNode;help?:string})=><label className="field"><span>{label}</span>{children}{help&&<small lang="vi" className="alert-field-help">{help}</small>}</label>
function AppScopePicker({scope,apps,onChange}:{scope:AlertAppScope;apps:State['apps'];onChange:(scope:AlertAppScope)=>void}){
 const [query,setQuery]=useState('')
 const selected=alertPackages(scope)
 const eligible=apps.filter(app=>app.available!==false&&app.packageName)
 const labels=new Map(eligible.map(app=>[app.packageName,[app.code,app.name].filter(Boolean).join(' · ')]))
 for(const pkg of selected)if(!labels.has(pkg))labels.set(pkg,'')
 const options=[...labels].filter(([pkg,label])=>(label+' '+pkg).toLowerCase().includes(query.trim().toLowerCase()))
 const toggle=(pkg:string)=>onChange({mode:'selected',packages:selected.includes(pkg)?selected.filter(x=>x!==pkg):[...selected,pkg]})

 return <fieldset className="alert-app-scope" lang="vi">
  <legend>Phạm vi app</legend>
  <p>Tất cả app sẽ theo dõi mọi campaign Android đang bật trong tài khoản. Chọn app cụ thể để áp dụng cùng bộ quy tắc cho các package bạn chọn.</p>
  <div className="alert-app-options">
   <label><input type="radio" name="alert-app-mode" checked={scope.mode==='all'} onChange={()=>onChange({mode:'all'})}/> Tất cả app</label>
   <label><input type="radio" name="alert-app-mode" checked={scope.mode==='selected'} onChange={()=>onChange({mode:'selected',packages:[]})}/> Chọn app cụ thể</label>
  </div>
  {scope.mode==='selected'&&<>
   <label className="field">Tìm theo mã app, tên hoặc package<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <p aria-live="polite">Đã chọn {selected.length} / {ALERT_APP_LIMIT} app</p>
   <div className="alert-app-list">
    {options.map(([pkg,label])=><label key={pkg}>
     <input type="checkbox" checked={selected.includes(pkg)} disabled={!selected.includes(pkg)&&selected.length>=ALERT_APP_LIMIT} onChange={()=>toggle(pkg)}/>
     <span>{label&&label!==pkg&&<strong>{label}</strong>}<small>{pkg}</small></span>
    </label>)}
    {!options.length&&<p>{labels.size?'Không tìm thấy app khớp với từ khóa.':'Chưa có danh sách app. Đồng bộ tài khoản Google Ads rồi tải lại workspace.'}</p>}
   </div>
  </>}
 </fieldset>
}
export function AlertsPage({customerId,state}:{customerId:string;state:State}){
 const [status,setStatus]=useState<AlertStatus|null>(null),[settings,setSettings]=useState(alertDefaults),[busy,setBusy]=useState('load'),[error,setError]=useState(''),[note,setNote]=useState(''),[consent,setConsent]=useState(false),[preview,setPreview]=useState<Preview|null>(null),[chats,setChats]=useState<{id:string;title:string}[]>([])
 const load=async()=>{const st=await request<AlertStatus>('status?customerId='+customerId);setStatus(st);setSettings(st.settings);setConsent(false);setPreview(null)}
 useEffect(()=>{let active=true;request<AlertStatus>('status?customerId='+customerId).then(st=>{if(active){setStatus(st);setSettings(st.settings)}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy('')});return()=>{active=false}},[customerId])
 const run=async(kind:string,fn:()=>Promise<void>)=>{setBusy(kind);setError('');setNote('');try{await fn()}catch(e){setError(e instanceof Error?e.message:'Request failed.')}finally{setBusy('')}}
 const change=<K extends keyof AlertSettings>(k:K,v:AlertSettings[K])=>{setSettings(s=>({...s,[k]:v}));setPreview(null)}
 const toggle=(k:RuleKey,enabled:boolean)=>change(k,{...settings[k],enabled})
 const selectNumber=(k:'cooldown',values:number[],unit:string)=><select value={settings[k]} onChange={e=>change(k,Number(e.target.value))}>{values.map(v=><option key={v} value={v}>{v} {unit}</option>)}</select>
 const scopeEmpty=settings.appScope.mode==='selected'&&!settings.appScope.packages.length
 const valid=validSettings(settings),other=!!status?.owner&&!status.owned,disabled=!!busy||other
 const save=()=>run('save',async()=>{await request('save',{customerId,settings,revision:status!.revision,consent});await load();setNote('Monitoring settings saved.')})
 const release=()=>{if(confirm('Stop monitoring and release this account subscription? Existing alerts are retained.'))void run('release',async()=>{await request('release',{customerId,confirm:'RELEASE_MONITORING'});await load();setNote('Monitoring stopped. Account can now be assigned again.')})}
 return <div className="alerts-page">
 {error&&<div className="notice warning" role="alert"><AlertTriangle size={17}/>{error}</div>}{note&&<div className="notice" role="status"><CheckCircle2 size={17}/>{note}</div>}
 {!status?<section className="panel"><Button loading={!!busy} loadingText="Loading monitoring settings…" onClick={()=>void run('load',load)}><RefreshCw size={16}/> Retry</Button></section>:<>
 <section className="panel">
 <div className="section-top"><div><h2><Bell size={18}/> Account monitoring</h2><p>{customerId} · {status.currency} · {status.timeZone}</p></div><Button variant="outline" loading={busy==='load'} disabled={!!busy} onClick={()=>{if(confirm('Reload settings and discard unsaved changes?'))void run('load',load)}}><RefreshCw size={15}/> Refresh</Button></div>
 <div className="alerts-status"><div><small>Telegram</small><strong>{status.configured?'Configured':'Not configured'}</strong></div><div><small>Global scheduler switch</small><strong>{status.scheduledEnabled?'Enabled':'Off'}</strong></div><div><small>Monitoring coordinator</small><strong>{status.owner||'Not assigned'}</strong></div><div><small>Last check</small><strong>{status.lastStatus||'Not run'}</strong><small>{date(status.lastRun)}</small></div><div><small>Next due (approx.)</small><strong>{date(status.nextDue)}</strong></div></div>
 <div className="alerts-team"><div className="section-top"><div><h3>UA with verified Ads access · {status.verifiedEmails.length}</h3><p>Shared access follows Google Ads permissions. One coordinator manages alert settings to prevent duplicate notifications.</p></div></div><div className="alerts-team-emails">{status.verifiedEmails.map(email=><span className="alerts-team-email" key={email}><CheckCircle2 size={15}/>{email}{email.toLowerCase()===status.owner?.toLowerCase()&&<small>Coordinator</small>}</span>)}</div>{status.teamPartial&&<p className="notice warning">Some team access could not be verified. Only workspace members whose Ads access was verified are listed. Refresh after UAs connect Google Ads.</p>}</div>
 {status.destinationChanged&&<p className="notice warning">Telegram destination changed. Owner must confirm it again before alerts resume.</p>}
 {status.lastError&&<p className="notice warning">{status.lastError}</p>}
 {other&&<p className="notice warning">This account has a monitoring coordinator. Your Google Ads access is unchanged; the coordinator manages this single alert subscription.</p>}
 {status.rulesChanged&&<p className="notice warning" lang="vi">Lịch cũ đã tạm dừng. Xem trước bộ quy tắc mới, bật lại Enable monitoring rồi lưu để tiếp tục gửi.</p>}
 {!status.scheduledEnabled&&<p className="notice warning">Scheduled delivery is off. You can still preview real metrics. An admin must enable the Cloudflare switch and Cron Trigger.</p>}
 <div className="actions">{(status.owned||other&&status.isAdmin)&&<Button variant="outline" loading={busy==='release'} disabled={!!busy} onClick={release}>Stop &amp; release monitoring</Button>}</div>
 </section>
 {status.isAdmin&&<section className="panel"><div className="section-top"><div><h2>Telegram setup</h2><p lang="vi">Find group IDs tìm nhóm đã tương tác với bot. Test Telegram gửi một tin thử tới nhóm đã cấu hình.</p></div><div className="actions"><Button variant="outline" disabled={!!busy||!status.tokenConfigured} loading={busy==='discover'} loadingText="Discovering…" onClick={()=>void run('discover',async()=>{const r=await request<{chats:{id:string;title:string}[]}>('discover',{});setChats(r.chats);if(!r.chats.length)setNote('No group found. Send a bot command in the group, then retry.')})}>Find group IDs</Button><Button variant="outline" disabled={!!busy||!status.configured} loading={busy==='test'} onClick={()=>void run('test',async()=>{const r=await request<{status:string;error:string}>('test',{});if(r.status!=='SENT')throw new Error(r.error);setNote('Telegram test sent.')})}><Send size={15}/> Test Telegram</Button></div></div>{chats.map(c=><p key={c.id}><strong>{c.title}</strong> · <code>{c.id}</code></p>)}</section>}
 {!other&&<section className="panel">
 <div className="section-top"><div><h2>Alert rules</h2><p>Dùng số liệu Google Ads đã ghi nhận từ đầu ngày hôm nay. Chi phí, install và ROAS có thể cập nhật khác thời điểm.</p></div><label className="alerts-toggle"><input type="checkbox" checked={settings.enabled} disabled={disabled} onChange={e=>change('enabled',e.target.checked)}/> Enable monitoring</label></div>
 <fieldset disabled={disabled} className="alerts-fieldset">
 <AppScopePicker scope={settings.appScope} apps={state.apps} onChange={scope=>change('appScope',scope)}/>
 <details className="advanced"><summary>Lịch gửi</summary><div className="form-grid alerts-config">
 <Field label="Nhịp kiểm tra" help="Hệ thống chia các tài khoản theo từng phút để kiểm tra khoảng 15 phút/lượt. Mỗi tài khoản cần bật Enable monitoring và lưu cấu hình một lần."><strong>{ALERT_INTERVAL_MINUTES} phút</strong></Field>
 <Field label="Cooldown per campaign / rule" help="Mỗi campaign nhận tối đa một cảnh báo cho mỗi quy tắc trong ngày. Qua ngày mới, khoảng chờ này vẫn áp dụng nếu lần gửi trước ở sát nửa đêm.">{selectNumber('cooldown',[60,120,240,480,720,1440],'min')}</Field>
 </div>
 </details>
 <div className="alerts-rules">{RULES.map(k=><div className="alert-rule" key={k}>
  <div className="section-top"><strong>{RULE_LABEL[k]}</strong><label className="alerts-toggle"><input type="checkbox" checked={settings[k].enabled} onChange={e=>toggle(k,e.target.checked)}/> Bật</label></div>
  <p lang="vi">{descriptions[k]}</p>
  {k==='zeroInstalls'&&<Field label={'Ngưỡng chi X ('+status.currency+')'} help="Nhập theo tiền tệ tài khoản. Ví dụ nhập 20 trên tài khoản USD để cảnh báo từ $20."><input type="number" min={0.01} max={1e7} step={0.01} disabled={!settings.zeroInstalls.enabled} value={settings.zeroInstalls.minSpend} onChange={e=>change('zeroInstalls',{...settings.zeroInstalls,minSpend:Number(e.target.value)})}/></Field>}
 </div>)}</div>
 {settings.enabled&&<label className="notice warning alerts-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I confirm every member of the configured Telegram group is authorized to view metrics for this account.</label>}
 </fieldset>
 <div className="actions alerts-actions"><Button variant="outline" disabled={!!busy||!valid} loading={busy==='preview'} loadingText="Reading Google Ads…" onClick={()=>void run('preview',async()=>setPreview(await request<Preview>('preview',{customerId,settings})))}><RefreshCw size={15}/> Preview now</Button><Button disabled={!!busy||!valid||settings.enabled&&(!status.configured||!consent||!RULES.some(k=>settings[k].enabled))} loading={busy==='save'} loadingText="Saving…" onClick={save}>Save settings</Button></div>
 {!valid&&<p className="notice warning" lang="vi">{scopeEmpty?'Chọn ít nhất một app hoặc chuyển sang Tất cả app.':'Kiểm tra ngưỡng chi và số app đã chọn.'}</p>}
 {preview&&<div className="alerts-preview"><h3>Preview · {preview.campaignCount} enabled campaigns</h3><p>Hôm nay {preview.day} · Lấy số liệu lúc {new Date(preview.checkedAt).toLocaleTimeString('vi-VN',{timeZone:preview.timeZone})} ({preview.timeZone}). Xem trước không gửi Telegram.</p>{preview.warnings.map(w=><p className="notice warning" key={w}>{w}</p>)}{preview.matches.length?preview.matches.map(m=><div className="alerts-match" key={m.campaignId+m.rule}><strong>{RULE_LABEL[m.rule]} · {m.name}</strong><small>{m.window} · {m.reason}</small></div>):<p>No matching rules with available data.</p>}</div>}
 </section>}
 {status.owned&&<section className="panel"><h2>Alert history</h2><p lang="vi">Xem 30 lần gửi gần nhất. Với trạng thái UNKNOWN, kiểm tra nhóm Telegram vì hệ thống không gửi lại cùng kỳ dữ liệu.</p>{status.events.length?status.events.map(e=><div className="alerts-event" key={e.id}><div className="section-top"><strong>{e.status} · {e.count} item(s)</strong><small>{date(e.createdAt)}</small></div>{e.error&&<p className="notice warning">{e.error}</p>}<pre>{e.summary}</pre></div>):<p>No delivery attempts yet.</p>}</section>}
 <div className="notice"><ShieldCheck size={17}/> Read-only monitoring. No campaign, ad group, budget or bidding changes are performed. Conversion value is Google Ads attributed data, not total AdMob revenue.</div>
 </>}
 </div>
}
