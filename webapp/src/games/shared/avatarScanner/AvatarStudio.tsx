import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,Check,ChevronDown,ImagePlus,LockKeyhole,ScanFace,SlidersHorizontal,X} from 'lucide-react'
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
import {MASTER_REFERENCE_PROMPT,MASTER_REFERENCE_PANELS} from './masterReference'
import type {ExpressionEvidence} from './expressionEvidence'
import type {OralEvidence} from './oralEvidence'
import {AI_REFERENCE_PROMPT,AI_REFERENCE_PANELS,AI_EXTENDED_PROMPT,AI_EXTENDED_PANELS,AI_REAR_PAIR_PROMPT,AI_COMPLETE_PANELS,AI_COMPLETE_PROMPT} from './aiReferencePrompt'
import type {TorsoReference,BodyFitReport} from './bodyReferenceFit'
import {makeTorsoFitProfile,restoreTorsoFitReference} from './torsoFitProfile'
import type {FullAvatarDownload} from './fullAvatar'
import './avatarStudio.css'

const BodyCoverageReview=lazy(()=>import('./BodyCoverageReview'))
const HeadInspector=lazy(()=>import('./HeadInspector'))
const PlayerPreview=lazy(()=>import('../../tiranastreets-november/PlayerPreview').then(m=>({default:m.PlayerPreview})))
const modes={front:'Front only',separate:'Separate photos',collage:'Collage',ai:'AI reference sheet',master:'28-view reference'}
const directions=['Front','Left · 30–45°','Right · 30–45°','Back']
const empty=()=>Array<File|null>(4).fill(null)
type Mode=keyof typeof modes

function studioHead(surface:MultiSurface,style:Hair,hue:string){
 const head=createHead(surface,style,hue)
 saveDirections(head,surface.scan?.rotations)
 return head
}

// The framing guide is inline so picking a photo needs no GLB, camera or GPU.
function Guide(){
 return <svg className="tpg-scan-guide" aria-hidden="true" viewBox="0 0 240 172" fill="none" strokeLinecap="round" strokeLinejoin="round">
  <defs>
   <linearGradient id="tpg-portrait" x2="0" y2="1"><stop stopColor="#6fa6bb" stopOpacity=".65"/><stop offset="1" stopColor="#5894b8" stopOpacity="0"/></linearGradient>
   <linearGradient id="tpg-beam"><stop stopColor="#dbff71" stopOpacity="0"/><stop offset=".5" stopColor="#dbff71"/><stop offset="1" stopColor="#dbff71" stopOpacity="0"/></linearGradient>
  </defs>
  <g stroke="#a1c5d5" strokeWidth="1.3">
   <path fill="url(#tpg-portrait)" d="M29 166Q34 146 58 140L92 128Q101 123 100 106Q88 96 85 80Q77 80 77 63Q77 58 82 60C74 -2 166 -2 158 60Q163 58 163 63Q163 80 155 80Q152 96 140 106Q139 123 148 128L182 140Q206 146 211 166"/>
   <path d="M100 106Q120 127 140 106M90 129Q120 157 150 129M82 60Q93 56 91 43Q117 54 139 36Q143 51 158 60"/>
   <path strokeOpacity=".72" d="M94 62Q102 58 110 62M130 62Q138 58 146 62M98 69H106M134 69H142M120 69L117 82L122 83M112 95Q120 98 128 95"/>
  </g>
  <g stroke="#c6eeff" strokeOpacity=".24" strokeWidth=".9">
   <path d="M85 80L102 69L120 84L138 69L155 80L128 95L120 117L112 95L85 80L120 84L155 80M102 69L112 95L120 84L128 95L138 69"/>
  </g>
  <g fill="#dafdff">{[[85,80],[102,69],[120,84],[138,69],[155,80],[112,95],[128,95],[120,117]].map(([cx,cy])=><circle key={cx+'-'+cy} cx={cx} cy={cy} r="1.7"/>)}</g>
  <path stroke="#d8fb50" strokeWidth="2.5" d="M56 42V29Q56 22 63 22H76M164 22H177Q184 22 184 29V42M56 108V121Q56 128 63 128H76M164 128H177Q184 128 184 121V108"/>
  <path d="M15 77H225" stroke="url(#tpg-beam)" strokeWidth="2"/>
 </svg>
}

function PhotoSlot({label,slot,file,disabled,onChange,hero}:{label:string;hero?:boolean;slot?:number;file:File|null;disabled:boolean;onChange:(file:File)=>void}){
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
  {hero?<>{src?<img className="tpg-scan-photo" src={src} alt="Selected front view"/>:<Guide/>}
   <strong className="tpg-scan-pick"><ImagePlus size={18}/>{file?'Change photo':'Choose a photo'}</strong>
  </>:<>
  {src?<img src={src} alt=""/>:<span aria-hidden="true">+</span>}
  <strong>{label}</strong><small>{file?'Replace photo':'Choose photo'}{slot&&' '+slot}</small></>}
 </label>
}

type Props={accountId:string;onClose:()=>void}
export default function AvatarStudio(props:Props){
 const scope=avatarScope(props.accountId)
 return <Studio key={scope??'guest'} {...props} scope={scope}/>
}
function Studio({accountId,onClose,scope}:Props & {scope:string|null}){
 const [editingPhotos,setEditingPhotos]=useState(false)
 const [showFormats,setShowFormats]=useState(false)
 const [showTools,setShowTools]=useState(false)
 const overlay=useRef<HTMLDivElement>(null)
 const top=()=>requestAnimationFrame(()=>overlay.current?.scrollTo({top:0}))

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
 const [masterEvidence,setMasterEvidence]=useState<{headId:string;expression?:ExpressionEvidence;oral?:OralEvidence;expressionError?:boolean;oralError?:boolean}|null>(null)
 const [bodyReference,setBodyReference]=useState<TorsoReference|null>(null)
 const savedFitBody=useRef<string|null>(null)
 const [fitReport,setFitReport]=useState<BodyFitReport|null>(null)
 const [fullReady,setFullReady]=useState(false)
 const viewRenderer=useRef<WebGLRenderer|null>(null)
 const fullExporter=useRef<(()=>Promise<FullAvatarDownload>)|null>(null)
 const onFullBodyReady=useCallback((exporter:(()=>Promise<FullAvatarDownload>)|null,report?:BodyFitReport)=>{
  if(!exporter)viewRenderer.current=null
  if(mounted.current){fullExporter.current=exporter;setFullReady(!!exporter);setFitReport(report??null)}
 },[])
 const promptBox=useRef<HTMLTextAreaElement>(null)
 async function copyReferencePrompt(){
  try{await navigator.clipboard.writeText(mode==='master'?MASTER_REFERENCE_PROMPT:aiPrompt);setCopyStatus('Prompt copied.')}
  catch{promptBox.current?.focus();promptBox.current?.select();setCopyStatus('Select and copy the prompt manually.')}
 }
 const [closeUp,setCloseUp]=useState<number|null>(null)
 const [angles,setAngles]=useState<string[]>([]),[retry,setRetry]=useState(0)
 // Changing body, clothing or Career settings must not re-encode the
 // saved textures or add another wrapper node on each save/reload.
 const encoded=useRef<Blob|null>(null)
 const [saved,setSaved]=useState(false)
 const active=useRef<AbortController|null>(null),revision=useRef(0)
 const mounted=useRef(true),raw=useRef<MultiSurface|null>(null),owned=useRef<Group|null>(null)
 const retired=useRef<{group:Group;keep?:Surface}[]>([])
 const selected=avatarBody(body)
 const suggestion=raw.current?.bodyMatch
 function chooseBody(id:string){
  if(selected.id===id)return
  if(savedFitBody.current&&savedFitBody.current!==id){savedFitBody.current=null;setBodyReference(null)}
  setReviewed(false);setBody(id);setMessage('Opening preview…')
 }
 const count=mode==='separate'?(photos[3]?4:3):1
 const complete=photos.slice(0,count).every(Boolean)
 const [previewFailed,setPreviewFailed]=useState(false)
 const onPreview=useCallback((v:PreviewState)=>{
  if(!mounted.current)return
  setPreviewFailed(!v.ready && !v.message.startsWith('Loading '))
  setReviewed(v.ready)
  if(!active.current)setMessage(v.ready?'Preview ready. Drag to turn or pinch to zoom.':v.message)
 },[])
 const lastViews=useRef<Group|null>(null)
 // Generating four PNGs reads back GPU pixels. Pay for that only if
 // the user opens Customize, using the already mounted preview context.
 const onHeadReady=useCallback((renderer:WebGLRenderer,model:Group)=>{
  if(mounted.current && owned.current===model)viewRenderer.current=renderer
 },[])
 useEffect(()=>{
  const renderer=viewRenderer.current
  if(!showTools||editingPhotos||inspect||!reviewed||!renderer||!head||lastViews.current===head)return
  try{
   const views=renderHeadViews(renderer,head)
   if(views.length===4)lastViews.current=head
   setAngles(views)
  }catch{setAngles([])}
 },[showTools,editingPhotos,inspect,reviewed,head])
 function install(next:Group|null,keep?:Surface,map=false){
  setInspect(map);setEditingPhotos(false);setMasterEvidence(null)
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
   const id=avatarBody(value.body).id,restored=restoreTorsoFitReference(value.torsoFit,id)
   setBody(id);setBodyReference(restored);savedFitBody.current=restored?id:null
   if(restored)setGeneratedPreview(true)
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
  setBusy(true);setMessage('Opening local scanner…')
  try{
   const {scanSet}=await import('./scan')
   const master=mode==='master'
   const report=(m:string)=>{if(current())setMessage(m)}
   let parts:Awaited<ReturnType<typeof import('./masterReference').splitMasterReference>>|undefined
   if(master){report('Preparing 28 reference views on this device…');parts=await (await import('./masterReference')).splitMasterReference(photos[0]!,controller.signal)}
   if(!current())return
   const neutral=parts?.neutral
   const surface=await scanSet(neutral?[neutral]:photos.slice(0,count) as File[],report,
    master?{layout:'aiSheetComplete',rear:3}:mode==='ai'?{layout:aiLayout,rear:3}:mode==='collage'?{layout,rear}:undefined,controller.signal,mode==='ai'&&!completeSheet?rearPair??undefined:undefined)
   if(!current()){surface.face.dispose();return}
   const style=surface.crown||surface.rear&&surface.shell?'photo':hair==='photo'?'short':hair
   setHair(style)
   let next:Group
   try{next=studioHead(surface,style,hue);install(next)}catch(e){surface.face.dispose();throw e}
   setCapture(captureReview(surface,master||mode==='ai'?3:mode==='collage'?rear:undefined));setGeneratedPreview(master||mode==='ai')
   savedFitBody.current=null;setBodyReference(null)
   let nextReference:TorsoReference|null=null
   if(master||mode==='ai'){try{nextReference=await (await import('./bodyReferenceFit')).referenceFromSheet(neutral??photos[0]!,master?'aiSheetComplete':aiLayout)}catch{}}
   if(!current())return
   raw.current=surface
   if(parts){setPhotos(empty())
    const evidence:{headId:string;expression?:ExpressionEvidence;oral?:OralEvidence;expressionError?:boolean;oralError?:boolean}={headId:next.uuid}
    // Numerical reports only. The three temporary blobs die with this scan.
    try{evidence.expression=await (await import('./expressionEvidence')).scanExpressionEvidence(parts.expression,next,report,controller.signal,'generated')}catch{evidence.expressionError=true}
    if(!current())return
    try{evidence.oral=await (await import('./oralEvidence')).scanOralEvidence(parts.oral,report,controller.signal,'generated')}catch{evidence.oralError=true}
    if(!current())return
    parts=undefined;setMasterEvidence(evidence)
   }
   savedFitBody.current=null;setBodyReference(nextReference)
   if(surface.bodyMatch)setBody(surface.bodyMatch.id)
   raw.current=surface;setPhotos(empty());setRearPair(null);setMessage('')
   setShowTools(false);setShowFormats(false);setMessage('Opening preview…');top()
  }catch(e){if(current())setMessage(e instanceof Error?e.message:'Try a clearer photo.')}
  finally{if(current()){active.current=null;setBusy(false)}}
 }
 const save=async()=>{
  if(!scope||!head||editingPhotos||inspect||!reviewed||busy)return
  setBusy(true)
  try{
   const blob=encoded.current??await exportHead(head)
   if(!mounted.current||scope!==avatarScope(accountId))return
   const torsoFit=fitReport?.applied?makeTorsoFitProfile(bodyReference,selected.id):null
   await saveAvatarHead(scope,{blob,outfit,body:selected.id,enabled:useCareer,...(torsoFit?{torsoFit}:{})})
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
    setSaved(false);install(null);raw.current=null;savedFitBody.current=null;setCapture(undefined);setGeneratedPreview(false);setBodyReference(null);setBody('turi');setUseCareer(false);setOutfit('original')
    setConsent(false);setPhotos(empty());setRearPair(null);setMode('front');setShowFormats(false);top()
    setMessage('Personal avatar removed. Turi is restored for the next game.')
   }
  }catch(e){if(mounted.current)setMessage(String(e))}
  finally{if(mounted.current)setBusy(false)}
 }
 const photoStep=!head||editingPhotos
 const goBack=()=>{
  setMessage('');setPhotos(empty());setRearPair(null);setInspect(false);setReviewed(false)
  setEditingPhotos(!photoStep);setShowFormats(false);setShowTools(false);top()
 }
 const inspectHead=()=>{setReviewed(false);setCloseUp(null);setInspect(!inspect);setMessage(inspect?'Opening preview…':'');top()}
 return <div className="tpg-studio-overlay" ref={overlay} role="dialog" aria-modal="true" aria-labelledby="tpg-studio-title">
 <main className="tpg-studio">
  <header>
   <h2 id="tpg-studio-title">Create 3D avatar</h2>
   <button className="tpg-studio-close" onClick={onClose} aria-label="Close avatar studio"><X size={19}/></button>
  </header>
  <ol className="tpg-studio-steps" aria-label="Avatar progress">
   <li aria-current={photoStep?'step':undefined}><b>{photoStep?'1':<Check size={15}/>}</b>Photo</li>
   <li aria-current={photoStep?undefined:'step'}><b>2</b>Preview</li>
  </ol>
  {photoStep?<div className="tpg-studio-input">
   <div className="tpg-scan-intro">
    <strong>{mode==='front'?'One photo is enough':modes[mode]}</strong>
    <p>{mode==='front'?'Face forward against a plain wall. Include your head, neck and shoulders.':
     mode==='master'?'One reference image contains all 28 views. The scanner splits it and reviews them locally.':mode==='ai'?'Import a reference sheet you already have or prepare one below.':
     'Keep both eyes visible in the side views. Include your neck and shoulders.'}</p>
   </div>
  <label className="tpg-studio-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>{
   revision.current++;setConsent(e.target.checked);if(!e.target.checked){setPhotos(empty());setRearPair(null)}
  }}/> {mode==='ai'||mode==='master'?'I own or have permission to use this likeness and understand the generated views are estimates. Import processing stays on this device.':'I’m using my own photos.'}</label>
  {mode==='front'&&<button type="button" disabled={busy} onClick={()=>{setMode('master');setConsent(false);setPhotos(empty());setShowFormats(false);setMessage('')}}>Import one 28-view reference image</button>}
  {mode==='master'&&<section className="tpg-ai-reference">
   <strong>One photo → one 28-view reference image</strong>
   <p>Attach your original photo to your image AI and copy this prompt. Generate one tall image, then upload it below. TonPlayGram does not upload the photo or use a paid AI.</p>
   <textarea ref={promptBox} aria-label="28-view reference prompt" rows={5} readOnly value={MASTER_REFERENCE_PROMPT}/>
   <button type="button" disabled={busy} onClick={copyReferencePrompt}>Copy 28-view prompt</button><small role="status">{copyStatus}</small>
   <details><summary>28 panel order · 4 columns × 7 rows</summary><div className="tpg-ai-reference-grid" style={{gridTemplateColumns:"repeat(4,minmax(0,1fr))"}}>{MASTER_REFERENCE_PANELS.map((label,i)=><span key={i}>{i+1}. {label}</span>)}</div></details>
   <small>12 neutral head/body views, 8 expressions, 8 mouth views. Expression and oral evidence is for review only, not new anatomy. The hidden features and clothes are estimates. Choose a high-resolution 4:7 image up to 24 MB and 32 megapixels.</small>
  </section>}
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
  <div className={'tpg-studio-photos '+(mode==='ai'||mode==='master'?'collage':mode)}>
   {(mode==='master'?['One 28-view reference image']:mode==='ai'?[completeSheet?'Twelve-view neutral reference sheet':extended?'Eight-view AI reference sheet':'Six-view AI reference sheet']:mode==='collage'?['Four views in one image']:directions.slice(0,mode==='front'?1:4)).map((label,i)=>
    <PhotoSlot hero={mode==='front'} key={label} label={label} slot={mode==='separate'?i+1:undefined} file={photos[i]} disabled={!consent||busy}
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

   {mode==='front'&&<small className="tpg-scan-note">Side and back views are estimated.</small>}
   {(complete||mode!=='front')&&<button className="tpg-studio-primary" disabled={!scope||!consent||!complete||busy} onClick={scan}>
    {busy?'Working…':'Create avatar'} <ArrowRight size={17}/></button>}
   {(message||!scope)&&<p role="status">{message||'Sign in to your account before scanning.'}</p>}
   <small className="tpg-studio-privacy"><LockKeyhole size={14}/>Your photos stay on this device.</small>
   {head&&<button disabled={busy} onClick={goBack}><ArrowLeft size={16}/>Back to preview</button>}
   <button className="tpg-studio-secondary" type="button" disabled={busy} aria-expanded={showFormats} onClick={()=>setShowFormats(!showFormats)}>
    {mode==='front'?'More photo options':'Change photo format'}<ChevronDown size={16}/></button>
   {showFormats&&<>
  <div className="tpg-studio-modes" aria-label="Photo format" role="group">
   {(Object.keys(modes) as Mode[]).map(v=><button aria-pressed={mode===v} key={v} disabled={busy} onClick={()=>{
    if(v!==mode){if(v==='ai'||v==='master'||mode==='ai'||mode==='master')setConsent(false);const keepFront=(v==='separate'&&mode==='front')||(v==='front'&&mode==='separate')
     setPhotos(keepFront?[photos[0],null,null,null]:empty());setMode(v);setShowFormats(false);setRearPair(null);setMessage('');setCopyStatus('');setRearCopy('')}
   }}>{modes[v]}</button>)}
  </div>

    <small>For better side detail, add separate angles or use a collage.</small>
    <button type="button" disabled={busy} aria-expanded={showTools} onClick={()=>setShowTools(!showTools)}>Studio tools</button>
    {showTools&&<Suspense fallback={null}><BodyCoverageReview enabled={consent&&!busy}/></Suspense>}
   </>}
  </div>:<section className="tpg-studio-result">
   {generatedPreview&&<small>Generated views are estimates.</small>}
   {!inspect&&masterEvidence&&masterEvidence.headId===head?.uuid&&<div className="tpg-map-check">
    <strong>28-view reference review</strong>
    <div>Neutral head scan complete. Body, expression and oral evidence were checked locally from the same upload.</div>
    {masterEvidence.expression?<small>{masterEvidence.expression.panels.filter(p=>p.status==='calibrated').length} expression targets measured.</small>:<small>Expression evidence unavailable; neutral scan is unchanged.</small>}
    {masterEvidence.oral?<small>{masterEvidence.oral.panels.filter(p=>p.status==='measured').length}/8 mouth views measured.</small>:<small>Oral evidence unavailable; neutral scan is unchanged.</small>}
    <button type="button" disabled={busy} onClick={inspectHead}>Review expressions and mouth</button>
   </div>}
   {inspect&&<Suspense fallback={<p>Opening head map…</p>}><HeadInspector head={head} capture={capture} masterEvidence={masterEvidence&&masterEvidence.headId===head?.uuid?masterEvidence:undefined} onDiscardMaster={kind=>setMasterEvidence(previous=>previous?{...previous,[kind]:undefined}:null)}/></Suspense>}

   {inspect?<button className="tpg-studio-primary" disabled={busy} onClick={inspectHead}>Try on body</button>:<>
   <div className="tpg-studio-preview"><Suspense fallback={<p>Loading body…</p>}>
    <PlayerPreview key={retry} url={selected.url} label="Your personal avatar" outfit={selected.id!=='rpm-current'?outfit:'original'}
     personalHead={head} onHeadReady={onHeadReady} onState={onPreview} bodyReference={bodyReference} onFullBodyReady={onFullBodyReady}/>
   </Suspense></div>
   {generatedPreview&&<small>{fitReport?.applied?(fitReport.denseApplied?.width||fitReport.denseApplied?.depth?`Observed contour fit: ${fitReport.denseApplied.contourPoints} projected edge points; ${fitReport.denseApplied.width} width and ${fitReport.denseApplied.depth} depth stations fitted at ${Math.round(fitReport.denseApplied.strength*100)}% safe correction.`:'Torso widths fitted from two agreeing synthetic body views.'):'Body proportions are estimated from the selected template.'} Other dimensions and clothing geometry remain estimated.</small>}
   {generatedPreview&&bodyReference?.pose&&bodyReference.pose.observations>0&&<small>Body pose evidence: {bodyReference.pose.observations} confidence-gated joint observations; {bodyReference.pose.joints.filter(Boolean).length} reconciled projected 3D joints. Inferred from images, not actual bone measurements.</small>}
   <p role="status">{message}</p>

   {previewFailed&&!reviewed&&!busy&&<button onClick={()=>setRetry(v=>v+1)}>Reload preview</button>}
   <label className="tpg-studio-consent"><input type="checkbox" checked={useCareer} disabled={busy} onChange={e=>setUseCareer(e.target.checked)}/>Use my avatar in local Tirana Career</label>
   <button className="tpg-studio-primary" disabled={!reviewed||busy} onClick={save}>Save on this device</button>
   <small>Save keeps the head and any fitted torso measurements on this device, not the original photos or full model. Solo Career uses the fit only with the matching verified body; otherwise it keeps the original proportions.</small>

   <div className="tpg-studio-actions">
    <button disabled={busy} onClick={goBack}><ArrowLeft size={16}/>Photos</button>
    <button disabled={busy} aria-expanded={showTools} onClick={()=>setShowTools(!showTools)}><SlidersHorizontal size={16}/>Customize</button>
   </div>
   {showTools&&<div className="tpg-studio-editor">
   <label className="tpg-studio-body">Character body<select value={selected.id} disabled={busy} onChange={e=>chooseBody(e.target.value)}>
    {AVATAR_BODIES.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
   {raw.current&&<div className="tpg-studio-match">
    {suggestion?<>
     <small>Suggested from {suggestion.shoulders?'neck and shoulders':'neck width'} · <strong>{avatarBody(suggestion.id).label}</strong></small>
     {selected.id!==suggestion.id&&<button disabled={busy} onClick={()=>chooseBody(suggestion.id)}>Use suggestion</button>}
    </>:<small>You can switch bodies here.</small>}
   </div>}
   {raw.current&&<div className="tpg-studio-style">
    <label>Hair<select value={hair} disabled={busy} onChange={e=>setHair(e.target.value as Hair)}>
     {(raw.current.crown||raw.current.rear&&raw.current.shell)&&<option value="photo">From photo</option>}
     <option value="short">Short</option><option value="crop">Crop</option><option value="bare">Shaved</option></select></label>
    <label>Color<input type="color" value={hue} disabled={busy||hair==='photo'} onChange={e=>setHue(e.target.value)}/></label>
    <button disabled={busy} onClick={()=>{if(raw.current)install(studioHead(raw.current,hair,hue),raw.current,inspect)}}>Apply hair</button>
   </div>}

   {selected.id!=='rpm-current'&&<div className="tpg-studio-style"><label>Outfit<select value={outfit} disabled={busy} onChange={e=>setOutfit(normalizeTuriOutfit(e.target.value))}>
    {availableTuriOutfits().map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label></div>}

    <button disabled={busy} onClick={inspectHead}><ScanFace size={18}/>Inspect 3D head</button>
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
   {fullReady&&<><button disabled={!reviewed||busy} onClick={downloadFull}>Download full rigged avatar (GLB)</button><small>Includes the fitted body, head and available authored clips with base template clothing. The local save keeps just the head and bounded fit measurements, not this full GLB.</small></>}

    {scope&&saved&&<button className="tpg-studio-remove" disabled={busy} onClick={remove}>Remove saved avatar</button>}
   </div>}
   </>}
  </section>}
 </main></div>
}
