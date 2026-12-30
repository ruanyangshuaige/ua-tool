import {useEffect,useState,type ReactNode} from 'react'
import {Bell,RefreshCw,Send,ShieldCheck,AlertTriangle,CheckCircle2} from 'lucide-react'
import {Button} from './components/ui/button'
import {alertDefaults,RULES,RULE_LABEL,validSettings,type AlertStatus,type AlertSettings,type RuleKey,type Evaluation} from './alerts-model'
import type {State} from './model'

type Preview={matches:Evaluation[];warnings:string[];campaignCount:number;day:string;today:string;cutoff:number;currency:string;timeZone:string}
const date=(n:number|null)=>n?new Date(n).toLocaleString():'—'
async function request<T>(path:string,body?:unknown):Promise<T>{
 const r=await fetch('/api/live/alerts/'+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await r.json()
 if(!r.ok)throw new Error(data.error||data.message||'Request failed ('+r.status+').')
 return data
}
const descriptions:Record<RuleKey,string>={
 spike:'ROAS campaigns · spend vs same hours yesterday, with low conversion value / cost.',
 highCpi:'CPI campaigns · last mature day, actual CPI vs current target.',
 noRevenue:'ROAS campaigns · spend today but Google Ads conversion value is zero.',
 drop:'Last mature day vs previous 7 days · installs (CPI) or primary conversions (ROAS).',
 scale:'ROAS campaigns · sustained ROAS above target and spend near current daily budget. Suggestion only.',
 noResults:'Last complete day · spend with zero installs (CPI) or primary conversions (ROAS).',
 lowRoas:'Last complete day · conversion value / cost below the current ROAS target by the selected percentage.',
 underPacing:'Consecutive complete days below the selected share of current daily budget. Requires earlier spend and a dedicated budget.'
}
const profiles: {label:string;rules:RuleKey[]}[]=[
 {label:'CPI acquisition',rules:['noResults','highCpi','drop','underPacing']},
 {label:'ROAS / IAA',rules:['noRevenue','lowRoas','spike','drop','underPacing','scale']},
 {label:'Spend protection',rules:['noResults','noRevenue','lowRoas','spike']},
]
const ruleGroups: {label:string;rules:RuleKey[]}[]=[
 {label:'Spend & tracking',rules:['noResults','noRevenue','spike']},
 {label:'Campaign performance',rules:['highCpi','lowRoas','drop']},
 {label:'Budget & scaling',rules:['underPacing','scale']},
]
const Field=({label,children,help}:{label:string;children:ReactNode;help?:string})=><label className="field"><span>{label}</span>{children}{help&&<small className="alert-field-help">{help}</small>}</label>
export function AlertsPage({customerId,state}:{customerId:string;state:State}){
 const [status,setStatus]=useState<AlertStatus|null>(null),[settings,setSettings]=useState(alertDefaults),[busy,setBusy]=useState('load'),[error,setError]=useState(''),[note,setNote]=useState(''),[consent,setConsent]=useState(false),[preview,setPreview]=useState<Preview|null>(null),[chats,setChats]=useState<{id:string;title:string}[]>([])
 const load=async()=>{const st=await request<AlertStatus>('status?customerId='+customerId);setStatus(st);setSettings(st.settings);setConsent(false);setPreview(null)}
 useEffect(()=>{let active=true;request<AlertStatus>('status?customerId='+customerId).then(st=>{if(active){setStatus(st);setSettings(st.settings)}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy('')});return()=>{active=false}},[customerId])
 const run=async(kind:string,fn:()=>Promise<void>)=>{setBusy(kind);setError('');setNote('');try{await fn()}catch(e){setError(e instanceof Error?e.message:'Request failed.')}finally{setBusy('')}}
 const change=<K extends keyof AlertSettings>(k:K,v:AlertSettings[K])=>{setSettings(s=>({...s,[k]:v}));setPreview(null)}
 const field=(k:RuleKey,key:string,label:string,min:number,max:number,step=1)=><Field label={label}><input type="number" min={min} max={max} step={step} value={(settings[k] as unknown as Record<string,number>)[key]} onChange={e=>change(k,{...settings[k],[key]:Number(e.target.value)})}/></Field>
 const toggle=(k:RuleKey,enabled:boolean)=>change(k,{...settings[k],enabled})
 const selectNumber=(k:'interval'|'cooldown'|'lagHours',values:number[],unit:string)=><select value={settings[k]} onChange={e=>change(k,Number(e.target.value))}>{values.map(v=><option key={v} value={v}>{v} {unit}</option>)}</select>
 const selectedProfile=profiles.find(profile=>RULES.every(key=>settings[key].enabled===profile.rules.includes(key)))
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
 {!status.scheduledEnabled&&<p className="notice warning">Scheduled delivery is off. You can still preview real metrics. An admin must enable the Cloudflare switch and Cron Trigger.</p>}
 <div className="actions">{(status.owned||other&&status.isAdmin)&&<Button variant="outline" loading={busy==='release'} disabled={!!busy} onClick={release}>Stop &amp; release monitoring</Button>}</div>
 </section>
 {status.isAdmin&&<section className="panel"><div className="section-top"><div><h2>Telegram setup</h2><p>One shared, authorized team group. Tokens stay in Cloudflare secrets.</p></div><div className="actions"><Button variant="outline" disabled={!!busy||!status.tokenConfigured} loading={busy==='discover'} loadingText="Discovering…" onClick={()=>void run('discover',async()=>{const r=await request<{chats:{id:string;title:string}[]}>('discover',{});setChats(r.chats);if(!r.chats.length)setNote('No group found. Send a bot command in the group, then retry.')})}>Find group IDs</Button><Button variant="outline" disabled={!!busy||!status.configured} loading={busy==='test'} onClick={()=>void run('test',async()=>{const r=await request<{status:string;error:string}>('test',{});if(r.status!=='SENT')throw new Error(r.error);setNote('Telegram test sent.')})}><Send size={15}/> Test Telegram</Button></div></div>{chats.map(c=><p key={c.id}><strong>{c.title}</strong> · <code>{c.id}</code></p>)}</section>}
 {!other&&<section className="panel">
 <div className="section-top"><div><h2>Alert rules</h2><p>Choose the rules that fit your campaigns. Spend thresholds use {status.currency}.</p></div><label className="alerts-toggle"><input type="checkbox" checked={settings.enabled} disabled={disabled} onChange={e=>change('enabled',e.target.checked)}/> Enable monitoring</label></div>
 <fieldset disabled={disabled} className="alerts-fieldset">
 <div className="alert-profiles">
  <strong>Rule presets</strong>
  <div className="actions">{profiles.map(profile=><Button key={profile.label} variant={selectedProfile===profile?"default":"outline"} aria-pressed={selectedProfile===profile} type="button" onClick={()=>{
   setSettings(current=>{
    const next={...current}
    for (const key of RULES) Object.assign(next,{[key]:{...current[key],enabled:profile.rules.includes(key)}})
    return next
   })
   setPreview(null)
   setNote(profile.label+' rules selected. Review thresholds and save.')
  }}>{profile.label}</Button>)}</div>
  <small><strong>{selectedProfile?.label ?? "Custom rules"}.</strong> Presets change which rules are on. Your thresholds, app scope and schedule stay as set.</small>
 </div><div className="form-grid alerts-config">
 <Field label="App scope" help="Monitor enabled Android App campaigns for this Google Ads account. Choose one app to focus on its package, or choose All Android apps to include every app in this account."><select value={settings.app} onChange={e=>change('app',e.target.value)}><option value="">All Android apps</option>{Array.from(new Map(state.apps.map(a=>[a.packageName,a])).values()).map(a=><option key={a.packageName} value={a.packageName}>{a.code} · {a.name} · {a.packageName}</option>)}{settings.app&&!state.apps.some(a=>a.packageName===settings.app)&&<option value={settings.app}>{settings.app}</option>}</select></Field>
 <Field label="Check interval (target)" help="How often the scheduler aims to check this account. With 15 min, it aims to evaluate rules every 15 minutes. Checks may run later as the scheduler processes accounts.">{selectNumber('interval',[15,30,60],'min')}</Field>
 <Field label="Cooldown per campaign / rule" help="Minimum time before repeating the same alert for the same campaign. With 60 min, another alert can be sent after one hour if a new reporting window still breaches the rule. Other rules and campaigns have their own cooldown.">{selectNumber('cooldown',[60,120,240,480,720,1440],'min')}</Field>
 <Field label="Reporting lag buffer" help={`Uses the account time zone (${status.timeZone}). With 3 hours, a check at 14:00 uses data through 10:59 for intraday rules. Daily rules start using yesterday at 03:00.`}>{selectNumber('lagHours',[2,3,4,5,6,8,12],'hours')}</Field></div>
 {ruleGroups.map(group=><section className="alert-rule-group" key={group.label}><h3>{group.label}</h3><div className="alerts-rules">{group.rules.map(k=><div className="alert-rule" key={k}><div className="section-top"><strong>{RULE_LABEL[k]}</strong><label className="alerts-toggle"><input type="checkbox" checked={settings[k].enabled} onChange={e=>toggle(k,e.target.checked)}/> On</label></div><p>{descriptions[k]}</p><div className="form-grid" style={{opacity:settings[k].enabled?1:.5}}>{k!=='underPacing'&&field(k,'minSpend','Min. spend ('+status.currency+')',.01,1e7,.01)}
 {k==='lowRoas'&&field(k,'belowTarget','Below current target by (%)',1,100)}
 {k==='underPacing'&&<>{field(k,'maxBudgetUsed','Daily spend below (% of budget)',1,99)}{field(k,'days','Consecutive days',2,7)}</>}
 {k==='spike'&&<>{field(k,'multiplier','Spend multiple vs yesterday',1.1,100,.1)}{field(k,'maxRoas','ROAS below (%)',0,100000)}</>}
 {k==='highCpi'&&<>{field(k,'aboveTarget','CPI above target (%)',1,1000)}{field(k,'minInstalls','Minimum installs',1,1e7)}</>}
 {k==='drop'&&<>{field(k,'dropPercent','Volume drop (%)',1,100)}{field(k,'minBaseline','Min. average daily volume',1,1e7)}</>}
 {k==='scale'&&<>{field(k,'aboveTarget','ROAS above target (%)',0,1000)}{field(k,'minBudgetUsed','Daily spend / current budget (%)',1,200)}{field(k,'days','Consecutive days',2,7)}</>}
 </div></div>)}</div></section>)}<label className="alerts-toggle"><input type="checkbox" checked={settings.recovery} onChange={e=>change('recovery',e.target.checked)}/> Send one recovery notification when the next valid observation returns to normal</label>
 {settings.enabled&&<label className="notice warning alerts-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I confirm every member of the configured Telegram group is authorized to view metrics for this account.</label>}
 </fieldset>
 <div className="actions alerts-actions"><Button variant="outline" disabled={!!busy||!valid} loading={busy==='preview'} loadingText="Reading Google Ads…" onClick={()=>void run('preview',async()=>setPreview(await request<Preview>('preview',{customerId,settings})))}><RefreshCw size={15}/> Preview now</Button><Button disabled={!!busy||!valid||settings.enabled&&(!status.configured||!consent||!RULES.some(k=>settings[k].enabled))} loading={busy==='save'} loadingText="Saving…" onClick={save}>Save settings</Button></div>
 {!valid&&<p className="notice warning">Check numeric limits.</p>}
 {preview&&<div className="alerts-preview"><h3>Preview · {preview.campaignCount} enabled campaigns</h3><p>Daily window: {preview.day} · Today: {preview.today}, completed hours before {preview.cutoff}:00 ({preview.timeZone}). No Telegram message sent.</p>{preview.warnings.map(w=><p className="notice warning" key={w}>{w}</p>)}{preview.matches.length?preview.matches.map(m=><div className="alerts-match" key={m.campaignId+m.rule}><strong>{RULE_LABEL[m.rule]} · {m.name}</strong><small>{m.window} · {m.reason}</small></div>):<p>No matching rules with available data.</p>}</div>}
 </section>}
 {status.owned&&<section className="panel"><h2>Alert history</h2><p>Last 30 delivery attempts. Unknown outcomes are not retried for the same observation window.</p>{status.events.length?status.events.map(e=><div className="alerts-event" key={e.id}><div className="section-top"><strong>{e.status} · {e.count} item(s)</strong><small>{date(e.createdAt)}</small></div>{e.error&&<p className="notice warning">{e.error}</p>}<pre>{e.summary}</pre></div>):<p>No delivery attempts yet.</p>}</section>}
 <div className="notice"><ShieldCheck size={17}/> Read-only monitoring. No campaign, ad group, budget or bidding changes are performed. Conversion value is Google Ads attributed data, not total AdMob revenue.</div>
 </>}
 </div>
}
