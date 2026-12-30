import {useEffect,useRef,useState} from 'react'
import type {Object3D} from 'three'
import './expressionEvidence.css'
import {EXPRESSION_REFERENCE_PANELS,EXPRESSION_REFERENCE_PROMPT,scanExpressionEvidence,type ExpressionEvidence} from './expressionEvidence'

type Props={head:Object3D;initialReport?:ExpressionEvidence;onDiscardInitialReport?:()=>void;onPreview:(target:string,strength:number)=>void;onClear:()=>void}
const percent=(n:number)=>Math.round(n*100)+'%'
export default function ExpressionEvidencePanel({head,onPreview,onClear,initialReport,onDiscardInitialReport}:Props){
 const [consent,setConsent]=useState(false),[source,setSource]=useState<ExpressionEvidence['source']>('generated')
 const [file,setFile]=useState<File|null>(null),[result,setResult]=useState<ExpressionEvidence|null>(initialReport??null)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[copy,setCopy]=useState('')
 const prompt=useRef<HTMLTextAreaElement>(null),active=useRef<AbortController|null>(null)
 const latestHead=useRef(head);latestHead.current=head
 useEffect(()=>{
  setConsent(false);setFile(null);setResult(initialReport??null);setBusy(false);setMessage(initialReport?'Analyzed locally from the single 28-view upload.':'')
  return ()=>{active.current?.abort();active.current=null}
 },[head,initialReport])
 function clear(){
  if(initialReport)onDiscardInitialReport?.()
  active.current?.abort();active.current=null
  setFile(null);setResult(null);setBusy(false);setMessage('');onClear()
 }
 async function copyPrompt(){
  try{await navigator.clipboard.writeText(EXPRESSION_REFERENCE_PROMPT);setCopy('Expression prompt copied.')}
  catch{prompt.current?.focus();prompt.current?.select();setCopy('Select and copy the prompt manually.')}
 }
 async function analyze(){
  if(!file||!consent||busy)return
  onClear();setResult(null);setBusy(true)
  const controller=new AbortController(),originalHead=head;active.current=controller
  const current=()=>active.current===controller&&!controller.signal.aborted&&latestHead.current===originalHead
  setMessage('Opening local expression analysis…')
  try{
   const report=await scanExpressionEvidence(file,head,m=>{if(current())setMessage(m)},controller.signal,source)
   if(current()){setResult(report);setMessage('Expression analysis finished. Source photos are released.')}
  }catch(e){if(current())setMessage(e instanceof Error?e.message:'Expression analysis failed.')}
  finally{if(current()){active.current=null;setBusy(false);setFile(null)}}
 }
 const calibrated=result?.panels.filter(p=>p.status==='calibrated').length??0
 const limited=result?.panels.filter(p=>p.status==='capacity-limited').length??0
 return <section className="tpg-expression-preview tpg-ai-reference tpg-expression-evidence" aria-label="Optional expression photo evidence">
  <details open={initialReport?true:undefined}>
   <summary>Expression photos · optional evidence for mimicry</summary>
   <div className="tpg-expression-evidence-content">
   <p>After scanning a neutral head, upload one separate eight-panel expression sheet. This compares observed landmark motion with the actual supported shapes; it does not reconstruct new anatomy or authenticate identity.</p>
   <div className="tpg-ai-reference-grid" style={{gridTemplateColumns:'repeat(4,minmax(0,1fr))'}} aria-label="Expression panel order">
    {EXPRESSION_REFERENCE_PANELS.map((p,i)=><span key={p}>{i+1}. {p}</span>)}
   </div>
   <textarea ref={prompt} readOnly rows={5} aria-label="Expression reference prompt" value={EXPRESSION_REFERENCE_PROMPT}/>
   <button type="button" onClick={copyPrompt}>Copy expression prompt</button>
   {copy&&<small role="status">{copy}</small>}
   <p>Use your own expression photos in the specified order when available. AI-generated views are estimates, not evidence of the person's actual movement.</p>
   <label>Reference type
    <select aria-label="Expression reference type" disabled={busy} value={source} onChange={e=>{setSource(e.target.value as ExpressionEvidence['source']);clear()}}>
     <option value="generated">AI-generated sheet</option><option value="captured">My captured photos</option><option value="unknown">Unknown</option>
    </select>
   </label>
   <label className="tpg-studio-consent"><input type="checkbox" checked={consent} onChange={e=>{setConsent(e.target.checked);if(!e.target.checked)clear()}}/> I own or have permission to use this likeness. The sheet is processed locally; photos and raw landmarks are not saved or uploaded.</label>
   <small>4 columns × 2 rows. 2:1 preferred, 3:2 (1536 × 1024) also supported. Keep the full face within each tile.</small>
   <label>Eight-panel expression sheet<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Eight-panel expression sheet" disabled={!consent||busy} onChange={e=>{const f=e.currentTarget.files?.[0];if(f&&consent){setFile(f);setResult(null);setMessage('');onClear()}e.currentTarget.value=''}}/></label>
   {file&&<small>Ready: {file.name}</small>}
   <div className="tpg-map-tools"><button type="button" disabled={!consent||!file||busy} onClick={analyze}>Analyze expression photos</button>
    <button type="button" disabled={!file&&!busy&&!result} onClick={clear}>{busy?'Cancel':'Clear evidence'}</button>
   </div>
   {message&&<small role="status">{message}</small>}
   {result&&<div className="tpg-expression-evidence-results" aria-label="Expression evidence results">
    <p>{result.geometryCompatible?'Neutral geometry is compatible (not identity verification).':'Neutral geometry was rejected.'} Source: {result.source}.</p>
    <p>{calibrated} target gains measured; {limited} capacity-limited. {calibrated?'Preview measured gains below.':'No supported within-capacity calibration; the avatar remains unchanged.'}</p>
    {!!limited&&<small>Capacity-limited means the source expression exceeds the current safe rig; gain stays at 1, not a newly reconstructed expression.</small>}
    {result.panels.map((row,i)=><div className="tpg-map-check" data-status={row.status} key={row.panel+':'+i}>
     <strong>{row.panel} · {row.status}</strong>
     {row.target&&<div>{row.target} · gain {row.strength?.toFixed(2)}</div>}
     {row.observed!==undefined&&row.capacity!==undefined&&row.residual!==undefined&&<small>
      Relative motion: observed {row.observed.toFixed(3)}, rig capacity {row.capacity.toFixed(3)}, residual {percent(row.residual)}. Lower residual is closer to measured landmark motion.
     </small>}
     {row.status!=='capacity-limited'&&<small>{row.reason}</small>}
     {row.status==='calibrated'&&row.target&&row.strength!==undefined&&<button type="button" onClick={()=>onPreview(row.target!,row.strength!)}>Preview measured gain</button>}
    </div>)}
    <small>These values affect inspection previews only. They are not written into neutral geometry, saved head or game data.</small>
   </div>}
   </div>
  </details>
 </section>
}
