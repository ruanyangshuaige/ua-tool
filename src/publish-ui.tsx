import {appImageCheck,encodedImageDimensions} from './image-spec'
import {useEffect,useRef,useState} from 'react'
import {Button} from './components/ui/button'
import {AlertCircle,ShieldCheck,CheckCircle2,RefreshCw,X,ExternalLink,Plus,Trash2} from 'lucide-react'
import {campaignName,uid,type State} from './model'
import {originalImage,imageBase64,restoreOriginal} from './assets'
import {PUBLISH_IMAGE_LIMIT,type PublishInput,type PublishJob,type PublishMode,type ExistingCampaign} from './publish-types'
async function call<T>(path:string,body?:unknown):Promise<T>{
 const r=await fetch('/api/live/publish/'+path,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 let v:any;try{v=await r.json()}catch{throw Error('Worker response unavailable. Check connection and Job history.')}
 if(!r.ok)throw Error(v.error||'Request failed');return v
}
async function originals(s:State,mode:PublishMode){
 const groups=mode.kind==='campaigns'?s.draft.filter(c=>mode.draftIds.includes(c.id)).flatMap(c=>c.groups):mode.groups
 const ids=[...new Set(groups.map(g=>g.creativeId))]
 const images:Record<string,string>={}
 let size=0
 for(const id of ids){const creative=s.creatives.find(c=>c.id===id);if(!creative)throw Error('Creative is missing. Select a valid creative set.');for(const img of creative.images){if(images[img.id])continue;let file:Blob;try{file=await originalImage(img.id)}catch{throw Error('Missing original: '+img.name+'. Re-upload the same image file from this browser in Creative Library.')}const dims=encodedImageDimensions(new Uint8Array(await file.arrayBuffer()));const reason=dims?appImageCheck(dims.width,dims.height).error:'Cannot read image dimensions';if(reason)throw Error(creative.name+' / '+img.name+': '+reason+'. Replace the image in Creative Library.');size+=file.size;if(size>PUBLISH_IMAGE_LIMIT)throw Error('Original images exceed 8 MiB for one batch. Select fewer campaigns/groups.');images[img.id]=await imageBase64(file)}}
 return images
}
const counts=(j:PublishJob)=>j.summary.campaigns.reduce((n,c)=>n+c.groups.length,0)
function JobResult({job}:{job:PublishJob}){
 return <div className="publish-result">
  <div className={'notice '+(job.status==='CREATED'?'':'warning')} role="status">{job.status==='CREATED'?<CheckCircle2 size={19}/>:<AlertCircle size={19}/>}<div><strong>{job.status==='CREATED'?'Created on Google Ads · PAUSED':job.status==='REJECTED'?'Batch rejected · no resources created':job.status==='VALIDATED'?'Validated · no resources created':job.status==='CREATING'?'Creation submitted · outcome pending':'Outcome unknown · do not retry'}</strong><p>Batch {job.id} · {job.summary.customerId} · {counts(job)} ad groups</p></div></div>
  {job.error&&<pre className="publish-errors">{job.error}</pre>}
  {job.status==='CREATED'&&<div className="publish-receipts">{job.receipt.filter(x=>['campaign','adGroup','adGroupAd'].includes(x.kind)).map((x,i)=><div key={i} className="review-row"><div><strong>{x.name}</strong><small>{x.resourceName}</small></div><span className="badge green">{x.kind==='adGroupAd'?'Under paused group':'PAUSED'}</span></div>)}</div>}
  {['UNKNOWN','CREATING'].includes(job.status)&&<p className="muted">Check the actual Google Ads account and this receipt before doing anything else. The tool will not retry automatically.</p>}
 </div>
}
export function RealPublishDialog({customerId,state,initialMode,save,onClose,onJobs,onRemove}:{customerId:string;state:State;initialMode:PublishMode;save:()=>Promise<number>;onClose:()=>void;onJobs:()=>void;onRemove?:(ids:string[])=>void}){
 const [mode,setMode]=useState(initialMode),[nonPolitical,setNonPolitical]=useState(false),[confirm,setConfirm]=useState(false),[phase,setPhase]=useState<'idle'|'validating'|'validated'|'creating'|'done'|'unknown'>('idle'),[err,setErr]=useState(''),[job,setJob]=useState<PublishJob|null>(null),[enabled,setEnabled]=useState<boolean|null>(null),[restoring,setRestoring]=useState(false),[restoreMessage,setRestoreMessage]=useState('')
 const payload=useRef<(PublishInput&{expectedRevision:number})|null>(null),lock=useRef(false)
 const busy=phase==='validating'||phase==='creating',groupTotal=mode.kind==='campaigns'?state.draft.filter(x=>mode.draftIds.includes(x.id)).reduce((n,c)=>n+c.groups.length,0):mode.groups.length
 const selectedGroups=mode.kind==='campaigns'?state.draft.filter(c=>mode.draftIds.includes(c.id)).flatMap(c=>c.groups):mode.groups
 const imageIssues=state.creatives.filter(c=>selectedGroups.some(g=>g.creativeId===c.id)).flatMap(c=>c.images.flatMap(i=>{const reason=appImageCheck(i.width,i.height).error;return reason?[c.name+' / '+i.name+': '+reason]:[]}))
 const validSelection=mode.kind==='campaigns'?mode.draftIds.length>0&&mode.draftIds.length<=15&&groupTotal<=50:mode.groups.length>0&&mode.groups.length<=30
 useEffect(()=>{let alive=true;call<{writeEnabled:boolean}>('status').then(x=>{if(alive)setEnabled(x.writeEnabled)}).catch(e=>{if(alive)setErr(e.message)});return()=>{alive=false}},[])
 useEffect(()=>{if(phase!=='creating')return;const before=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',before);return()=>window.removeEventListener('beforeunload',before)},[phase])
 const restore=async(files:FileList)=>{setRestoring(true);setRestoreMessage('');const groups=mode.kind==='campaigns'?state.draft.filter(c=>mode.draftIds.includes(c.id)).flatMap(c=>c.groups):mode.groups;const expected=new Set(state.creatives.filter(c=>groups.some(g=>g.creativeId===c.id)).flatMap(c=>c.images.map(i=>i.id)));let count=0;const failed:string[]=[];for(const file of Array.from(files)){try{await restoreOriginal(file,expected);count++}catch(e){failed.push(file.name+': '+(e as Error).message)}}setRestoreMessage(count+' original file(s) restored. '+failed.slice(0,4).join(' · '));setRestoring(false)}
 const validate=async()=>{
  if(lock.current||restoring||!nonPolitical||!validSelection||imageIssues.length)return
  lock.current=true;setPhase('validating');setErr('');setJob(null);setConfirm(false)
  try{const expectedRevision=await save(),images=await originals(state,mode),body:PublishInput&{expectedRevision:number}={customerId,mode,images,nonPolitical:true,expectedRevision};const result=await call<{job:PublishJob;writeEnabled:boolean}>('validate',body);payload.current=body;setJob(result.job);setEnabled(result.writeEnabled);setPhase('validated')}
  catch(e){payload.current=null;setErr((e as Error).message);setPhase('idle')}finally{lock.current=false}
 }
 const create=async()=>{
  if(lock.current||!confirm||!enabled||!job||job.status!=='VALIDATED'||!payload.current)return
  if(Date.now()>job.expiresAt){setErr('Validation expired. Validate again.');setPhase('idle');setJob(null);return}
  lock.current=true;setPhase('creating');setErr('')
  try{const r=await call<{job:PublishJob}>('create',{...payload.current,validationId:job.id,confirm:'CREATE_PAUSED'});setJob(r.job);setPhase('done')}
  catch(e){setErr((e as Error).message+'\nCheck Real Google Ads jobs before retrying. If a request reached Google Ads, the outcome may be unknown.');setPhase('unknown')}
  finally{lock.current=false;payload.current=null}
 }
 return <div className="overlay"><section className="modal wide" role="dialog" aria-modal="true" aria-label="Validate and create on Google Ads"><div className="modal-head"><h2>Validate & create on Google Ads</h2><Button variant="ghost" size="icon" aria-label="Close" disabled={busy} onClick={onClose}><X size={19}/></Button></div>
 <div className="modal-body form-stack">
 <div className="notice"><ShieldCheck size={20}/><div><strong>Real account {customerId} · Creation is always PAUSED</strong><p>First validate without writing. Only the final confirmation sends a real creation request. New campaigns and ad groups are paused on the server; the app ad is under a paused group. No existing campaign or conversion is edited.</p></div></div>
 {enabled===false&&<div className="notice warning"><AlertCircle size={18}/> Real creation disabled for your email. You can still run Google validation.</div>}
 {phase==='idle'&&<>
 {mode.kind==='campaigns'?<div><div className="section-top"><h3>Select saved drafts</h3><small>{mode.draftIds.length} / 15 campaigns · {groupTotal} / 50 groups</small></div><div className="publish-select-list">{state.draft.map(c=><label className="check-row" key={c.id}><input type="checkbox" checked={mode.draftIds.includes(c.id)} onChange={e=>setMode({...mode,draftIds:e.target.checked?[...mode.draftIds,c.id]:mode.draftIds.filter(x=>x!==c.id)})}/><div><strong>{campaignName(c,state)}</strong><small>{c.type} · {c.budget}/day · {c.groups.length} groups</small></div><span className="badge">PAUSED</span></label>)}</div></div>:<div><h3>{mode.groups.length} new ad groups in campaign {mode.campaignId}</h3>{mode.groups.map(g=><div className="review-row" key={g.id}><span>{g.name}</span><small>{state.creatives.find(c=>c.id===g.creativeId)?.name}</small><span className="badge">PAUSED</span></div>)}</div>}
 {imageIssues.length>0&&<div className="publish-errors" role="alert"><strong>Replace invalid images in Creative Library before validation:</strong>{imageIssues.map((x,i)=><div key={i}>{x}</div>)}</div>}
 <label className="checkline"><input type="checkbox" checked={nonPolitical} onChange={e=>setNonPolitical(e.target.checked)}/> I confirm this batch contains no EU political advertising.</label><small>Batch limit: 15 campaigns, 50 groups, 400 operations, 8 MiB original images. Select a smaller batch if assets are large.</small>
 </>}
 {phase==='validating'&&<div className="notice" role="status"><RefreshCw size={18}/> Saving drafts, reading original images, resolving GEO/language and validating with Google Ads…</div>}
 {job&&phase==='validated'&&<><div className="notice"><CheckCircle2 size={20}/><div><strong>Google validation passed</strong><p>{job.summary.operations} operations · No resources created · Valid for 10 minutes</p></div></div><h3>Validated configuration</h3>{job.summary.campaigns.map((c,i)=><div className="publish-summary" key={i}><div className="section-top"><strong>{c.name}</strong><span className="badge green">{c.existingId?'New groups PAUSED':'PAUSED'}</span></div><small>{c.app} · {c.existingId?'Existing campaign '+c.existingId+' · budget unchanged':c.strategy+' · '+c.target+' · '+c.budget+' '+c.currency+'/day'}</small>{!c.existingId&&<small>GEO: {c.include.join(', ')||'Worldwide'} · Exclude: {c.exclude.join(', ')||'None'} · {c.language} · {c.locationOption} · {c.start}{c.end?' → '+c.end:''}</small>}{c.conversions?.length?<small>Conversions: {c.conversions.join(' · ')}</small>:null}{c.groups.map(g=><div className="review-row" key={g.name}><span>{g.name}{g.creative&&<small>{g.creative}</small>}</span><small>{g.headlines} headlines · {g.descriptions} descriptions · {g.images} images · {g.videos} videos</small></div>)}</div>)}<label className="checkline"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> I checked the account, names, budget, targeting and assets. Create this exact batch on Google Ads in PAUSED status.</label></>}
 {phase==='creating'&&<div className="notice warning" role="status"><RefreshCw size={20}/> Creating once on Google Ads. Do not reload or close this tab.</div>}
 {phase==='done'&&job&&<JobResult job={job}/>}
 {err&&<pre className="publish-errors" role="alert">{err}</pre>}{phase==='idle'&&err.includes('Missing original:')&&<div className="field"><strong>Restore originals without editing the creative</strong><input type="file" accept="image/png,image/jpeg" multiple disabled={restoring} aria-label="Select original images" onChange={e=>{if(e.target.files)void restore(e.target.files);e.target.value=''}}/><small>Choose the identical file(s) on your computer. The tool checks the file hash; it will not use a thumbnail or a different image.</small>{restoreMessage&&<small role="status">{restoreMessage}</small>}</div>}
 {phase==='unknown'&&<div className="notice warning">The tool will not automatically retry. Open the real job history and check Google Ads first.</div>}
 </div><div className="modal-foot">
 <Button variant="outline" disabled={busy} onClick={onClose}>{phase==='done'||phase==='unknown'?'Close':'Cancel'}</Button>
 {phase==='idle'&&<Button disabled={!nonPolitical||!validSelection||busy||restoring||imageIssues.length>0} onClick={validate}><ShieldCheck size={16}/> Validate on Google Ads</Button>}
 {phase==='validated'&&<><Button variant="outline" onClick={()=>{setPhase('idle');setJob(null);setConfirm(false);payload.current=null}}>Edit selection / revalidate</Button><Button disabled={!confirm||!enabled} onClick={create}>Create paused on Google Ads</Button></>}
 {(phase==='done'||phase==='unknown')&&<><Button variant="outline" onClick={onJobs}>Real job history</Button>{phase==='done'&&job?.status==='CREATED'&&mode.kind==='campaigns'&&onRemove&&<Button onClick={()=>onRemove(mode.draftIds)}>Remove published drafts & view jobs</Button>}</>}
 </div></section></div>
}
export function RealPublishHistory({customerId}:{customerId:string}){
 const [jobs,setJobs]=useState<PublishJob[]>([]),[err,setErr]=useState(''),[busy,setBusy]=useState(false),[enabled,setEnabled]=useState(false)
 const refresh=async()=>{setBusy(true);setErr('');try{const r=await call<{jobs:PublishJob[];writeEnabled:boolean}>('history?customerId='+encodeURIComponent(customerId));setJobs(r.jobs);setEnabled(r.writeEnabled)}catch(e){setErr((e as Error).message)}finally{setBusy(false)}}
 useEffect(()=>{void refresh()},[customerId])
 return <section className="panel"><div className="section-top"><div><h2>Real Google Ads jobs</h2><p>Creation receipts for your email and current account. {enabled?'Real creation enabled.':'Validate-only unless enabled by admin.'}</p></div><Button variant="outline" disabled={busy} onClick={refresh}><RefreshCw size={15}/> Refresh</Button></div>{err&&<div className="notice warning">{err}</div>}{!jobs.length&&!busy&&<p className="muted">No real creation attempts yet.</p>}{jobs.map(j=><div className="job-card" key={j.id}><small>{new Date(j.createdAt).toLocaleString()} · {j.summary.account}</small><JobResult job={j}/><details><summary>Validated names / budget</summary>{j.summary.campaigns.map((c,i)=><div className="review-row" key={i}><span>{c.name}</span><small>{c.budget} {c.currency} · {c.groups.length} groups</small></div>)}</details></div>)}<a className="live-link" href="https://ads.google.com/" target="_blank" rel="noreferrer">Open Google Ads <ExternalLink size={14}/></a></section>
}
export function RealGroups({customerId,state,onReview}:{customerId:string;state:State;onReview:(mode:PublishMode)=>void}){
 const [campaigns,setCampaigns]=useState<ExistingCampaign[]>([]),[selected,setSelected]=useState(''),[groups,setGroups]=useState([{id:uid(),name:'Creative Test 1',creativeId:state.creatives[0]?.id||''}]),[busy,setBusy]=useState(false),[err,setErr]=useState('')
 const refresh=async()=>{setBusy(true);setErr('');try{const r=await call<{campaigns:ExistingCampaign[]}>('campaigns?customerId='+encodeURIComponent(customerId));setCampaigns(r.campaigns);setSelected(old=>r.campaigns.some(c=>c.id===old)?old:r.campaigns[0]?.id||'')}catch(e){setErr((e as Error).message)}finally{setBusy(false)}}
 useEffect(()=>{void refresh()},[customerId])
 const current=campaigns.find(c=>c.id===selected),valid=!!current&&groups.length>0&&groups.length<=30&&groups.every(g=>g.name.trim()&&state.creatives.some(c=>c.id===g.creativeId))&&new Set(groups.map(g=>g.name.trim().toLowerCase())).size===groups.length
 return <section className="panel"><div className="section-top"><div><h2>Add ad groups to Google Ads</h2><p>Existing Android App campaigns · new groups always Paused · no new budget</p></div><Button variant="outline" disabled={busy} onClick={refresh}><RefreshCw size={15}/> Sync campaigns</Button></div>{err&&<div className="notice warning">{err}</div>}<label className="field"><span>Real campaign</span><select value={selected} onChange={e=>setSelected(e.target.value)}>{!campaigns.length&&<option value="">{busy?'Loading…':'No eligible campaigns'}</option>}{campaigns.map(c=><option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}</select></label>{current&&<small className="muted">{current.app} · Parent status: {current.status} · existing campaign remains unchanged</small>}
 <div className="publish-select-list">{groups.map((g,i)=><div className="publish-group-row" key={g.id}><label className="field"><span>Ad group {i+1}</span><input value={g.name} onChange={e=>setGroups(x=>x.map(v=>v.id===g.id?{...v,name:e.target.value}:v))}/></label><label className="field"><span>Creative</span><select value={g.creativeId} onChange={e=>setGroups(x=>x.map(v=>v.id===g.id?{...v,creativeId:e.target.value}:v))}>{state.creatives.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><Button variant="ghost" size="icon" title="Remove group" disabled={groups.length===1} onClick={()=>setGroups(x=>x.filter(v=>v.id!==g.id))}><Trash2 size={16}/></Button></div>)}</div><div className="actions"><Button variant="outline" disabled={groups.length>=30} onClick={()=>setGroups(x=>[...x,{id:uid(),name:'Creative Test '+(x.length+1),creativeId:x[x.length-1]?.creativeId||state.creatives[0]?.id||''}])}><Plus size={16}/> Add group</Button><Button disabled={!valid||busy} onClick={()=>onReview({kind:'groups',campaignId:selected,groups})}>Review & validate real groups</Button></div></section>
}
