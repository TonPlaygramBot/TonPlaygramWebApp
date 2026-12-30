import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react'
import type {Group,WebGLRenderer} from 'three'
import {availableTuriOutfits,normalizeTuriOutfit,type TuriOutfit} from '../../tiranastreets-november/turiWardrobe.mjs'
import {rememberCareerChoice} from '../../tiranastreets-november/street-career/careerChoice'
import type {PreviewState} from '../../tiranastreets-november/PlayerPreview'
import {createHead,type Hair,type Surface} from './portrait'
import {disposeHead,exportHead,parseHead} from './headModel'
import {avatarScope,readAvatar,removeAvatarHead,saveAvatarHead} from './storage'
import {AVATAR_BODIES,avatarBody} from './bodies'
import {renderHeadViews} from './headViews'
import {saveDirections} from './inspectionCamera'
import {captureReview,type CaptureReview} from './captureReview'
import type {MultiSurface} from './multiView'
import {type Layout} from './photoLayout'
import ReferencePackPrompt from './ReferencePackPrompt'
import {AI_REFERENCE_PROMPT,AI_REFERENCE_PANELS,AI_EXTENDED_PROMPT,AI_EXTENDED_PANELS,AI_REAR_PAIR_PROMPT,AI_COMPLETE_PANELS,AI_COMPLETE_PROMPT} from './aiReferencePrompt'
import type {TorsoReference,BodyFitReport} from './bodyReferenceFit'
import type {FullAvatarDownload} from './fullAvatar'
import './avatarStudio.css'

const BodyCoverageReview=lazy(()=>import('./BodyCoverageReview'))
const TuriVoiceLab=lazy(()=>import('./TuriVoiceLab'))
const HeadInspector=lazy(()=>import('./HeadInspector'))
const PlayerPreview=lazy(()=>import('../../tiranastreets-november/PlayerPreview').then(m=>({default:m.PlayerPreview})))
const modes={front:'Front only',separate:'Separate photos',collage:'Collage',ai:'AI reference sheet'}
const directions=['Front','Left · 30–45°','Right · 30–45°','Back']
const empty=()=>Array<File|null>(4).fill(null)
type Mode=keyof typeof modes

function studioHead(surface:MultiSurface,style:Hair,hue:string){
 const head=createHead(surface,style,hue)
 saveDirections(head,surface.scan?.rotations)
 return head
}

function PhotoSlot({label,slot,file,disabled,onChange}:{label:string;slot?:number;file:File|null;disabled:boolean;onChange:(file:File)=>void}){
 const [src,setSrc]=useState('')
 useEffect(()=>{
  if(!file){setSrc('');return}
  const url=URL.createObjectURL(file)
  setSrc(url)
  return()=>URL.revokeObjectURL(url)
 },[file])
 return <label className="tpg-studio-photo">
  <input aria-label={label} aria-description={slot?'Photo '+slot:undefined} type="file" accept="image/*" disabled={disabled} onChange={e=>{
   const f=e.currentTarget.files?.[0]
   if(f)onChange(f)
   e.currentTarget.value=''
  }}/>
  {src?<img src={src} alt=""/>:<span aria-hidden="true">+</span>}
  <strong>{label}</strong><small>{file?'Replace photo':'Choose photo'}{slot&&' '+slot}</small>
 </label>
}

type Props={accountId:string;onClose:()=>void}
export default function AvatarStudio(props:Props){
 const scope=avatarScope(props.accountId)
 return <Studio key={scope??'guest'} {...props} scope={scope}/>
}
function Studio({accountId,onClose,scope}:Props & {scope:string|null}){
 const [turiLab,setTuriLab]=useState(false)
 const [mode,setMode]=useState<Mode>('front'),[layout,setLayout]=useState<Layout>('grid')
 const [precision,setPrecision]=useState<6|8|12>(12)
 const extended=precision===8,completeSheet=precision===12
 const aiLayout=completeSheet?'aiSheetComplete':extended?'aiSheetExtended':'aiSheet'
 const aiPrompt=completeSheet?AI_COMPLETE_PROMPT:extended?AI_EXTENDED_PROMPT:AI_REFERENCE_PROMPT
 const aiPanels=completeSheet?AI_COMPLETE_PANELS:extended?AI_EXTENDED_PANELS:AI_REFERENCE_PANELS
 const [rear,setRear]=useState(3),[body,setBody]=useState<string>('turi')
 const [photos,setPhotos]=useState(empty),[consent,setConsent]=useState(false)
 const [rearPair,setRearPair]=useState<File|null>(null),[rearCopy,setRearCopy]=useState('')
 const rearPrompt=useRef<HTMLTextAreaElement>(null)
 async function copyRearPair(){try{await navigator.clipboard.writeText(AI_REAR_PAIR_PROMPT);setRearCopy('Rear prompt copied.')}catch{rearPrompt.current?.focus();rearPrompt.current?.select();setRearCopy('Select and copy the prompt manually.')}}
 const [head,setHead]=useState<Group|null>(null),[busy,setBusy]=useState(false),[reviewed,setReviewed]=useState(false)
 const [message,setMessage]=useState(''),[hair,setHair]=useState<Hair>('short'),[hue,setHue]=useState('#33271e')
 const [outfit,setOutfit]=useState<TuriOutfit>('original'),[useCareer,setUseCareer]=useState(false)
 const [inspect,setInspect]=useState(false)
 const [capture,setCapture]=useState<CaptureReview>()
 const [generatedPreview,setGeneratedPreview]=useState(false),[copyStatus,setCopyStatus]=useState('')
 const [bodyReference,setBodyReference]=useState<TorsoReference|null>(null)
 const [fitReport,setFitReport]=useState<BodyFitReport|null>(null)
 const [fullReady,setFullReady]=useState(false)
 const fullExporter=useRef<(()=>Promise<FullAvatarDownload>)|null>(null)
 const onFullBodyReady=useCallback((exporter:(()=>Promise<FullAvatarDownload>)|null,report?:BodyFitReport)=>{
  if(mounted.current){fullExporter.current=exporter;setFullReady(!!exporter);setFitReport(report??null)}
 },[])
 const promptBox=useRef<HTMLTextAreaElement>(null)
 async function copyReferencePrompt(){
  try{await navigator.clipboard.writeText(aiPrompt);setCopyStatus('Prompt copied.')}
  catch{promptBox.current?.focus();promptBox.current?.select();setCopyStatus('Select and copy the prompt manually.')}
 }
 const [closeUp,setCloseUp]=useState<number|null>(null)
 const [angles,setAngles]=useState<string[]>([]),[retry,setRetry]=useState(0)
 // Changing body, clothing or Career settings must not re-encode the
 // saved textures or add another wrapper node on each save/reload.
 const encoded=useRef<Blob|null>(null)
 const [saved,setSaved]=useState(false)
 const active=useRef<AbortController|null>(null),revision=useRef(0),preview=useRef<HTMLDivElement>(null)
 const mounted=useRef(true),raw=useRef<MultiSurface|null>(null),owned=useRef<Group|null>(null)
 const retired=useRef<{group:Group;keep?:Surface}[]>([])
 const selected=avatarBody(body)
 const suggestion=raw.current?.bodyMatch
 function chooseBody(id:string){
  if(selected.id===id)return
  setReviewed(false);setBody(id);setMessage('Opening preview…')
 }
 const count=mode==='separate'?(photos[3]?4:3):1
 const complete=photos.slice(0,count).every(Boolean)
 const onPreview=useCallback((v:PreviewState)=>{
  if(mounted.current){setReviewed(v.ready);if(!active.current)setMessage(v.ready?'Preview ready. Drag to turn or pinch to zoom.':v.message)}
 },[])
 const lastViews=useRef<Group|null>(null)
 const onHeadReady=useCallback((renderer:WebGLRenderer,model:Group)=>{
  if(!mounted.current||owned.current!==model||lastViews.current===model)return
  try{
   const views=renderHeadViews(renderer,model)
   if(views.length===4)lastViews.current=model
   setAngles(views)
  }catch{setAngles([])}
 },[])
 function install(next:Group|null,keep?:Surface,map=false){
  setInspect(map)
  const last=owned.current
  lastViews.current=null;encoded.current=null;owned.current=next;setHead(next);setReviewed(false);setAngles([]);setCloseUp(null)
  if(last)retired.current.push({group:last,keep})
 }
 useEffect(()=>{for(const item of retired.current.splice(0))disposeHead(item.group,item.keep?.face)},[head])
 useEffect(()=>{
  mounted.current=true
  const initial=revision.current
  if(scope)void readAvatar(scope).then(async value=>{
   if(!value||!mounted.current||initial!==revision.current)return
   setSaved(true)
   const result=await parseHead(value.blob)
   if(!mounted.current||scope!==avatarScope(accountId)||initial!==revision.current){disposeHead(result);return}
   install(result);encoded.current=value.blob;setOutfit(normalizeTuriOutfit(value.outfit));setUseCareer(value.enabled)
   setBody(avatarBody(value.body).id)
   setMessage('Your saved avatar is on this device.')
  }).catch(()=>{if(mounted.current&&initial===revision.current)setMessage('Could not open your saved avatar. Try a new scan.')})
  return()=>{
   mounted.current=false;revision.current++;active.current?.abort()
   for(const item of retired.current.splice(0))disposeHead(item.group,item.keep?.face)
   if(owned.current)disposeHead(owned.current)
   owned.current=null;raw.current=null
  }
 },[scope,accountId])
 const scan=async()=>{
  if(!scope||!consent||!complete||busy)return
  const operation=++revision.current,controller=new AbortController()
  active.current=controller
  const current=()=>mounted.current&&operation===revision.current&&scope===avatarScope(accountId)
  setTuriLab(false);setBusy(true);setMessage('Opening local scanner…')
  try{
   const {scanSet}=await import('./scan')
   const surface=await scanSet(photos.slice(0,count) as File[],m=>{if(current())setMessage(m)},
    mode==='ai'?{layout:aiLayout,rear:3}:mode==='collage'?{layout,rear}:undefined,controller.signal,mode==='ai'&&!completeSheet?rearPair??undefined:undefined)
   if(!current()){surface.face.dispose();return}
   const style=surface.crown||surface.rear&&surface.shell?'photo':hair==='photo'?'short':hair
   setHair(style)
   try{install(studioHead(surface,style,hue),undefined,true)}catch(e){surface.face.dispose();throw e}
   setCapture(captureReview(surface,mode==='ai'?3:mode==='collage'?rear:undefined));setGeneratedPreview(mode==='ai')
   let nextReference:TorsoReference|null=null
   if(mode==='ai'){try{nextReference=await (await import('./bodyReferenceFit')).referenceFromSheet(photos[0]!,aiLayout)}catch{}}
   if(!current())return
   setBodyReference(nextReference)
   if(surface.bodyMatch)setBody(surface.bodyMatch.id)
   raw.current=surface;setPhotos(empty());setRearPair(null);setMessage('')
   requestAnimationFrame(()=>preview.current?.scrollIntoView({block:'nearest'}))
  }catch(e){if(current())setMessage(e instanceof Error?e.message:'Try a clearer photo.')}
  finally{if(current()){active.current=null;setBusy(false)}}
 }
 const save=async()=>{
  if(!scope||!head||inspect||!reviewed||busy)return
  setBusy(true)
  try{
   const blob=encoded.current??await exportHead(head)
   if(!mounted.current||scope!==avatarScope(accountId))return
   await saveAvatarHead(scope,{blob,outfit,body:selected.id,enabled:useCareer})
   if(scope!==avatarScope(accountId))return
   // A previously selected public guest would override the new local
   // profile on the next lobby visit. Only switch after an opted-in save.
   if(useCareer)rememberCareerChoice()
   if(mounted.current){
    encoded.current=blob;setSaved(true)
    setMessage(useCareer?'Saved on this device. Choose “My avatar / Turi” in Career to play.':'Saved on this device. Career is off for this avatar.')
   }
  }catch(e){if(mounted.current)setMessage(String(e))}
  finally{if(mounted.current)setBusy(false)}
 }
 const downloadFull=async()=>{
  const exporter=fullExporter.current;if(!exporter||!reviewed||busy)return
  setBusy(true);setMessage('Exporting complete rigged avatar…')
  try{const result=await exporter();if(!mounted.current)return
   const url=URL.createObjectURL(result.blob),link=document.createElement('a')
   link.href=url;link.download='tonplaygram-full-avatar.glb';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
   setMessage('Full avatar exported · '+result.animations.length+' authored animation clips.')
  }catch(e){if(mounted.current)setMessage(e instanceof Error?e.message:'Full avatar export failed.')}
  finally{if(mounted.current)setBusy(false)}
 }
 const remove=async()=>{
  if(!scope||busy)return
  revision.current++;setBusy(true)
  try{
   await removeAvatarHead(scope)
   if(mounted.current){
    setSaved(false);install(null);raw.current=null;setCapture(undefined);setGeneratedPreview(false);setBodyReference(null);setBody('turi');setUseCareer(false);setOutfit('original')
    setMessage('Personal avatar removed. Turi is restored for the next game.')
   }
  }catch(e){if(mounted.current)setMessage(String(e))}
  finally{if(mounted.current)setBusy(false)}
 }
 return <div className="tpg-studio-overlay" role="dialog" aria-modal="true" aria-labelledby="tpg-studio-title">
 <main className="tpg-studio">
  <header><div><small>TONPLAYGRAM · AVATAR LAB</small><h2 id="tpg-studio-title">Create your 3D avatar</h2></div>
   <button onClick={onClose} aria-label="Close avatar studio">×</button></header>
  {!head&&!busy&&<><button type="button" aria-expanded={turiLab} onClick={()=>setTuriLab(v=>!v)}>{turiLab?'Close Turi voice lab':'Test original Turi · voice & facial expressions'}</button>{turiLab&&<Suspense fallback={<p>Loading Turi voice lab…</p>}><TuriVoiceLab/></Suspense>}</>}
  <div className="tpg-studio-modes" aria-label="Photo format" role="group">
   {(Object.keys(modes) as Mode[]).map(v=><button aria-pressed={mode===v} key={v} disabled={busy} onClick={()=>{
    if(v!==mode){if(v==='ai'||mode==='ai')setConsent(false);setMode(v);setPhotos(empty());setRearPair(null);setMessage('');setCopyStatus('');setRearCopy('')}
   }}>{modes[v]}</button>)}
  </div>
  <p>Use a plain, contrasting wall. Show your whole head, neck and the tops of both shoulders for a body suggestion. {mode==='front'?'Look straight ahead. The sides and back are estimated.':
    'Keep both eyes visible when you turn left and right. Centre the back of your head in the rear view.'}</p>
  <label className="tpg-studio-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>{
   setConsent(e.target.checked);if(!e.target.checked){setPhotos(empty());setRearPair(null)}
  }}/> {mode==='ai'?'I own or have permission to use this likeness and understand the generated views are estimates. Import processing stays on this device.':'These are my own photos. Processing stays on this device.'}</label>
  {mode==='ai'&&<section className="tpg-ai-reference">
   <strong>One photo → Sheet 1 · {precision} neutral views</strong>
   <div className="tpg-studio-modes" role="group" aria-label="AI sheet precision">{([12,8,6] as const).map(value=><button type="button" key={value} aria-pressed={precision===value} disabled={busy} onClick={()=>{if(precision!==value){setPrecision(value);setPhotos(empty());setRearPair(null);setCopyStatus('')}}}>{value===12?'12 views · complete':value===8?'8 views · more detail':'6 views · standard'}</button>)}</div>
   {completeSheet&&<ReferencePackPrompt disabled={busy}/>}
   <p>{completeSheet?'Alternatively, copy only the neutral sheet prompt below.':'Attach your original photo to an image AI of your choice and paste this prompt.'} No automatic upload, API or payment is required by TonPlayGram.</p>
   <div className="tpg-ai-reference-grid" style={precision>=8?{gridTemplateColumns:"repeat(4,minmax(0,1fr))"}:undefined} aria-label="Required panel order">{aiPanels.map((label,i)=><span key={label}>{i+1}. {label}</span>)}</div>
   <textarea ref={promptBox} aria-label="AI reference prompt" rows={5} readOnly value={aiPrompt}/>
   <button type="button" disabled={busy} onClick={copyReferencePrompt}>Copy reference prompt</button><small role="status">{copyStatus}</small>
   <small>{completeSheet?'Eight head views include both rear-oblique angles. Full-body front/back feed the existing bounded torso fit; the two side body panels are reserved for more detailed body fitting. Expression and oral sheets are separate in the head review.':extended?'Two stronger profile views improve side texture, ears and scalp when they align reliably.':'Four head panels feed the head fit.'} Generated views are estimates; clothing and unmeasured anatomy still depend on the rig.</small>
  </section>}
  <div className={'tpg-studio-photos '+(mode==='ai'?'collage':mode)}>
   {(mode==='ai'?[completeSheet?'Twelve-view neutral reference sheet':extended?'Eight-view AI reference sheet':'Six-view AI reference sheet']:mode==='collage'?['Four views in one image']:directions.slice(0,mode==='front'?1:4)).map((label,i)=>
    <PhotoSlot key={label} label={label} slot={mode==='separate'?i+1:undefined} file={photos[i]} disabled={!consent||busy}
     onChange={file=>setPhotos(prev=>prev.map((f,j)=>j===i?file:f))}/>)}
  </div>
  {mode==='ai'&&!completeSheet&&<details className="tpg-ai-reference">
   <summary>Two views behind the ears · optional neck detail</summary>
   <small>Generate this additional two-panel image from the same authorized photo. Approximate rear-left and rear-right 135°; preserve the complete hairline, ears, exposed neck and collar.</small>
   <textarea ref={rearPrompt} aria-label="AI rear-pair prompt" readOnly rows={4} value={AI_REAR_PAIR_PROMPT}/>
   <button disabled={busy} onClick={copyRearPair}>Copy rear-pair prompt</button><small role="status">{rearCopy}</small>
   <div className="tpg-studio-photos collage"><PhotoSlot label="Two rear-oblique views in one image" file={rearPair} disabled={!consent||busy} onChange={setRearPair}/></div>
   {rearPair&&<button disabled={busy} onClick={()=>setRearPair(null)}>Remove rear-pair image</button>}
  </details>}
  {mode==='separate'&&(photos[3]?<button disabled={busy} onClick={()=>setPhotos(prev=>[...prev.slice(0,3),null])}>Remove back photo</button>:
   <small>The back photo is optional. Without it, the model estimates the back.</small>)}
  {mode==='collage'&&<div className="tpg-studio-style">
   <label>Equal panels<select value={layout} disabled={busy} onChange={e=>setLayout(e.target.value as Layout)}>
    <option value="grid">2 × 2 grid</option><option value="row">One row</option><option value="column">One column</option></select></label>
   <label>Back of head<select value={rear} disabled={busy} onChange={e=>setRear(Number(e.target.value))}>
    {directions.map((_,i)=><option key={i} value={i}>Panel {i+1}</option>)}</select></label>
   <small>Count across each row from the top left. The scanner identifies the other three angles.</small>
  </div>}
  <button className="tpg-studio-primary" disabled={!scope||!consent||!complete||busy} onClick={scan}>
   {busy?'Working…':mode==='ai'?'Build avatar from AI sheet':mode==='collage'?'Scan four panels':mode==='front'?'Build from front photo':'Scan '+count+' photos'}</button>
  {!head&&<p role="status">{message||(!scope?'Sign in to your account before scanning.':'Use a close-up with a neutral expression.')}</p>}
  {head&&<><section ref={preview} className="tpg-studio-result">
   <strong>{inspect?'1 · Check your 3D head':'2 · Choose a body'}</strong>
   {generatedPreview&&<p className="tpg-ai-reference-notice">AI-generated reference fit. Details from unseen angles are estimates, not captured measurements.</p>}
   {inspect&&<Suspense fallback={<p>Opening head map…</p>}><HeadInspector head={head} capture={capture}/></Suspense>}
   {!inspect&&angles.length>0&&<>
    <div className="tpg-studio-angles" role="group" aria-label="Inspect head">{angles.map((src,i)=>
     <button key={i} aria-pressed={closeUp===i} onClick={()=>setCloseUp(closeUp===i?null:i)}>
      <img src={src} alt=""/>{directions[i].split(' ')[0]}
     </button>)}</div>
    {closeUp!==null&&<button className="tpg-studio-detail" aria-label="Close enlarged view" onClick={()=>setCloseUp(null)}>
     <img src={angles[closeUp]} alt={'3D model · '+directions[closeUp].split(' ')[0]}/>
    </button>}
    <small>Tap a view to inspect the fit. Unseen features are estimates.</small>
   </>}
   {raw.current&&<div className="tpg-studio-fit">
    {raw.current.scan?.profiles&&<span>Extra angles · {raw.current.scan.profiles.angles.map(a=>Math.abs(a)+'°').join(' / ')} · {raw.current.shell?.profileViews??0}/2 scalp support</span>}
    {raw.current.scan?.rearProfiles&&<span>Rear pair · {raw.current.scan.rearProfiles.registered}/2 registered · {raw.current.scan.rearProfiles.neckContributors}/2 neck texture</span>}
    {raw.current.shell&&<span>Contours · {raw.current.shell.views} {raw.current.shell.views===1?'view':'views'}</span>}
    <span>Ears · {raw.current.ears?.left&&raw.current.ears?.right?'Both sampled':raw.current.ears?.left||raw.current.ears?.right?'One sampled':'Estimated'}</span>
    <span>Hair · {raw.current.crown?'Crown sampled':raw.current.rear&&raw.current.shell?'Back sampled':'Estimated'}</span>
    <span>Neck width · {raw.current.neck?(raw.current.neck.estimatedWidth?'Estimated width':raw.current.neck.rear?'Back sampled':'Front sampled'):'Estimated'}</span>
    {raw.current.neck?.views?<span>Neck texture · {raw.current.neck.views} {raw.current.neck.views===1?'view':'views'}</span>:null}
   </div>}
   <button className={inspect?'tpg-studio-primary':undefined} disabled={busy} onClick={()=>{
    setReviewed(false);setCloseUp(null);setInspect(!inspect);setMessage(inspect?'Opening preview…':'')
    requestAnimationFrame(()=>preview.current?.scrollIntoView({block:'start'}))
   }}>{inspect?'Try on body':'Inspect 3D head'}</button>
   {inspect?(message&&<p role="status">{message}</p>):<>
   <label className="tpg-studio-body">Character body<select value={selected.id} disabled={busy} onChange={e=>chooseBody(e.target.value)}>
    {AVATAR_BODIES.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
   {raw.current&&<div className="tpg-studio-match">
    {suggestion?<>
     <small>Suggested from {suggestion.shoulders?'neck and shoulders':'neck width'} · <strong>{avatarBody(suggestion.id).label}</strong></small>
     {selected.id!==suggestion.id&&<button disabled={busy} onClick={()=>chooseBody(suggestion.id)}>Use suggestion</button>}
    </>:<small>No clear match. Choose a body or retake the front photo with your neck and shoulders visible.</small>}
   </div>}
   <div className="tpg-studio-preview"><Suspense fallback={<p>Loading body…</p>}>
    <PlayerPreview key={retry} url={selected.url} label="Your personal avatar" outfit={selected.id!=='rpm-current'?outfit:'original'}
     personalHead={head} onHeadReady={onHeadReady} onState={onPreview} bodyReference={bodyReference} onFullBodyReady={onFullBodyReady}/>
   </Suspense></div>
   {generatedPreview&&<small>{fitReport?.applied?'Torso widths fitted from two agreeing synthetic body views.':'Body proportions are estimated from the selected template.'} Other dimensions remain estimated.</small>}
   <p role="status">{message}</p>
   {fullReady&&<><button disabled={!reviewed||busy} onClick={downloadFull}>Download full rigged avatar (GLB)</button><small>Includes the fitted body, head and available authored clips with base template clothing. Local Career save still uses its existing head and body selection.</small></>}
   {!reviewed&&!busy&&<button onClick={()=>setRetry(v=>v+1)}>Reload preview</button>}
   </>}
  </section>
   {raw.current&&<div className="tpg-studio-style">
    <label>Hair<select value={hair} disabled={busy} onChange={e=>setHair(e.target.value as Hair)}>
     {(raw.current.crown||raw.current.rear&&raw.current.shell)&&<option value="photo">From photo</option>}
     <option value="short">Short</option><option value="crop">Crop</option><option value="bare">Shaved</option></select></label>
    <label>Color<input type="color" value={hue} disabled={busy||hair==='photo'} onChange={e=>setHue(e.target.value)}/></label>
    <button disabled={busy} onClick={()=>{if(raw.current)install(studioHead(raw.current,hair,hue),raw.current,inspect)}}>Apply hair</button>
   </div>}
   {!inspect&&<>
   {selected.id!=='rpm-current'&&<div className="tpg-studio-style"><label>Outfit<select value={outfit} disabled={busy} onChange={e=>setOutfit(normalizeTuriOutfit(e.target.value))}>
    {availableTuriOutfits().map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label></div>}
   <label className="tpg-studio-consent"><input type="checkbox" checked={useCareer} disabled={busy} onChange={e=>setUseCareer(e.target.checked)}/>Use my avatar in local Tirana Career</label>
   <button className="tpg-studio-primary" disabled={!reviewed||busy} onClick={save}>Save on this device</button>
   </>}
  </>}
  {scope&&saved&&<button disabled={busy} onClick={remove}>Remove saved avatar</button>}
  <Suspense fallback={null}><BodyCoverageReview enabled={consent&&!busy}/></Suspense>
 </main></div>
}
