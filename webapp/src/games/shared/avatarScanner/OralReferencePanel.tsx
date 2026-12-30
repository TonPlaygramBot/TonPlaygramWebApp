import {useEffect,useRef,useState} from 'react'
import './expressionEvidence.css'
import {ORAL_REFERENCE_PANELS,ORAL_REFERENCE_PROMPT,scanOralEvidence,type OralEvidence} from './oralEvidence'

const percent=(n:number)=>Math.round(n*100)+'%'
export default function OralReferencePanel({initialReport,onDiscardInitialReport}:{initialReport?:OralEvidence;onDiscardInitialReport?:()=>void}={}){
 const [consent,setConsent]=useState(false),[source,setSource]=useState<OralEvidence['source']>('generated')
 const [file,setFile]=useState<File|null>(null),[report,setReport]=useState<OralEvidence|null>(initialReport??null)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(initialReport?'Analyzed locally from the single 28-view upload.':''),[copy,setCopy]=useState('')
 const prompt=useRef<HTMLTextAreaElement>(null),active=useRef<AbortController|null>(null)
 useEffect(()=>()=>{active.current?.abort();active.current=null},[])
 function clear(){
  if(initialReport)onDiscardInitialReport?.()
  active.current?.abort();active.current=null;setFile(null);setReport(null);setBusy(false);setMessage('')
 }
 async function copyPrompt(){
  try{await navigator.clipboard.writeText(ORAL_REFERENCE_PROMPT);setCopy('Oral prompt copied.')}
  catch{prompt.current?.focus();prompt.current?.select();setCopy('Select and copy the prompt manually.')}
 }
 async function analyze(){
  if(!consent||!file||busy)return
  const controller=new AbortController();active.current=controller
  const current=()=>active.current===controller&&!controller.signal.aborted
  setReport(null);setBusy(true);setMessage('Opening local oral analysis…')
  try{
   const result=await scanOralEvidence(file,m=>{if(current())setMessage(m)},controller.signal,source)
   if(current()){setReport(result);setMessage('Oral evidence measured. Source photos released.')}
  }catch(e){if(current())setMessage(e instanceof Error?e.message:'Oral reference analysis failed.')}
  finally{if(current()){active.current=null;setBusy(false);setFile(null)}}
 }
 return <section className="tpg-expression-preview tpg-ai-reference tpg-expression-evidence" aria-label="Optional oral photograph evidence">
  <details open={initialReport?true:undefined}>
   <summary>Mouth, teeth and tongue · optional oral reference</summary>
   <div className="tpg-expression-evidence-content">
    <p>Upload the third 4 × 2 sheet to review visible mouth openings and oral colors. This does not establish dental identity, anatomy, exact tongue pose or physical jaw limits, and never changes the avatar.</p>
    <div className="tpg-ai-reference-grid" style={{gridTemplateColumns:'repeat(4,minmax(0,1fr))'}} aria-label="Oral panel order">
     {ORAL_REFERENCE_PANELS.map((p,i)=><span key={p}>{i+1}. {p}</span>)}
    </div>
    <textarea ref={prompt} readOnly rows={5} aria-label="Oral reference prompt" value={ORAL_REFERENCE_PROMPT}/>
    <button type="button" onClick={copyPrompt}>Copy oral prompt</button>
    {copy&&<small role="status">{copy}</small>}
    <p>AI-generated images estimate views that were not captured. Real consented references are better evidence of appearance but a photograph alone cannot establish exact oral geometry.</p>
    <label>Reference type
     <select aria-label="Oral reference type" disabled={busy} value={source} onChange={e=>{clear();setSource(e.target.value as OralEvidence['source'])}}>
      <option value="generated">AI-generated sheet</option><option value="captured">My captured photos</option><option value="unknown">Unknown</option>
     </select>
    </label>
    <label className="tpg-studio-consent"><input type="checkbox" checked={consent} onChange={e=>{setConsent(e.target.checked);if(!e.target.checked)clear()}}/> I own or have permission to use these photos. Analysis is local; photos and landmarks are not saved or uploaded.</label>
    <small>4 columns × 2 rows. 2:1 or 3:2 landscape (1536 × 1024); keep eyes, nose and complete mouth in every tile.</small>
    <label>Eight-panel oral sheet<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Eight-panel oral sheet" disabled={!consent||busy} onChange={e=>{const f=e.currentTarget.files?.[0];if(f&&consent){setFile(f);setReport(null);setMessage('')}e.currentTarget.value=''}}/></label>
    {file&&<small>Ready: {file.name}</small>}
    <div className="tpg-map-tools"><button type="button" disabled={!consent||!file||busy} onClick={analyze}>Analyze oral photos</button>
     <button type="button" disabled={!file&&!busy&&!report} onClick={clear}>{busy?'Cancel':'Clear evidence'}</button>
    </div>
    {message&&<small role="status">{message}</small>}
    {report&&<div className="tpg-expression-evidence-results" aria-label="Oral evidence results">
     <p>Source: {report.source}. {report.panels.filter(p=>p.status==='measured').length} of 8 tiles support interior color sampling. The label describes the requested pose, not verified tongue or tooth position.</p>
     {report.panels.map(row=><div className="tpg-map-check" data-status={row.status==='limited'?'capacity-limited':row.status} key={row.panel}>
      <strong>{row.panel} · {row.status}</strong>
      {row.apertureRatio!==undefined&&<div>Central lip opening: {percent(row.apertureRatio)} of lip width (2D)</div>}
      {row.sampleCount!==undefined&&row.status==='measured'&&<small>Inside lip outline: {percent(row.apparentLightNeutral!)} light-neutral pixels; {percent(row.apparentWarmPink!)} warm-pink pixels; {row.sampleCount} sampled locations. Color is not segmentation of teeth or tongue.</small>}
      <small>{row.reason}</small>
     </div>)}
     <small>Evidence is for inspection only. No geometry, texture, rig, GLB or saved game data is changed.</small>
    </div>}
   </div>
  </details>
 </section>
}
