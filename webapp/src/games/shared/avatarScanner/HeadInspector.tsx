import {useEffect,useMemo,useRef,useState} from 'react'
import {ACESFilmicToneMapping, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, Vector2, WebGLRenderer, type Group,type Mesh} from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {releasePreviewResources} from './headModel'
import {headScene} from './headViews'
import {centerInspection,directions,inspectDetail,inspectionTaps,inspectionViews,isDirection,readDirections,type InspectionView} from './inspectionCamera'
import {facialPreview,expressionNames,type FacialExpression} from './facialExpressions'
import type {CaptureReview} from './captureReview'
import {createFacialRig} from '../characterFace/facialRig'
import {createVoiceManager} from '../characterFace/voiceManager'
import VoicePreview,{type VoicePreviewApi} from './VoicePreview'
import ExpressionEvidencePanel from './ExpressionEvidencePanel'
import OralReferencePanel from './OralReferencePanel'

const modes=['Photo','Shape','Mesh'] as const
type Mode=typeof modes[number]

// Mount instead of PlayerPreview until try-on. The model's geometry and maps
// still belong to the studio. Only the collar and inspection materials are ours.
export default function HeadInspector({head,capture}:{head:Group,capture?:CaptureReview}){
 const mount=useRef<HTMLDivElement>(null)
 const [mode,setMode]=useState<Mode>('Photo')
 const [zoomed,setZoomed]=useState(false)
 const [failed,setFailed]=useState(false)
 const [voiceApi,setVoiceApi]=useState<VoicePreviewApi|null>(null)
 const [expression,setExpression]=useState<FacialExpression>('Neutral')
 const [intensity,setIntensity]=useState(.75)
 const [measured,setMeasured]=useState<{target:string;strength:number;headId:string}|null>(null)
 const photos=useMemo(()=>readDirections(head),[head])
 const [angle,setAngle]=useState<InspectionView|null>('Front')
 const check=angle&&isDirection(angle)&&capture?.[angle]
 const api=useRef<{view:(v:InspectionView)=>void;show:(m:Mode)=>void;zoom:()=>void;express:(e:FacialExpression,strength:number)=>void;measure:(target:string,strength:number)=>void}|null>(null)
 useEffect(()=>{
  const node=mount.current
  if(!node)return
  setFailed(false)
  setZoomed(false)
  const stage=headScene(head)
  if(!stage){setFailed(true);return}
  const {camera,scene}=stage
  const face=facialPreview(stage.pivot)
  setExpression('Neutral')
  setIntensity(.75)
  setMeasured(null)
  let half=stage.half
  setAngle('Front')
  let renderer:WebGLRenderer
  try{renderer=new WebGLRenderer({antialias:true})}
  catch{face?.dispose();stage.dispose();setFailed(true);return}
  const canvas=renderer.domElement
  canvas.setAttribute('aria-label','Rotatable 3D head')
  renderer.toneMapping=ACESFilmicToneMapping
  renderer.toneMappingExposure=1.2
  renderer.setPixelRatio(Math.min(1.5,window.devicePixelRatio||1))
  node.appendChild(canvas)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.minZoom=.75
  controls.maxZoom=3
  const shape=new MeshStandardMaterial({color:0xd5c6ae,roughness:.86,side:DoubleSide})
  const solid=new MeshStandardMaterial({color:0x296475,roughness:.92,side:DoubleSide,
   polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})
  const mesh=new MeshBasicMaterial({color:0x91f6dc,wireframe:true,transparent:true,opacity:.38})
  let active:Mode='Photo'
  const draw=()=>{
   // Write the visible surface depth first so rear triangles do not show
   // through the face. This second pass is only used for mesh inspection.
   scene.overrideMaterial=active==='Mesh'?solid:active==='Shape'?shape:null
   renderer.render(scene,camera)
   if(active==='Mesh'){
    scene.overrideMaterial=mesh
    renderer.autoClear=false
    try{renderer.render(scene,camera)}finally{renderer.autoClear=true}
   }
  }
  // The normal inspector remains event-driven. Only an explicitly played
  // local dialogue starts a short-lived render loop; no mic/camera access.
  const speechRig=createFacialRig(stage.pivot),audio=new Audio()
  const voice=createVoiceManager(audio,speechRig)
  let speechFrame=0,voiceClosed=false,voiceGeneration=0
  const measuredSurfaces=['Portrait','OralCavity'].map(name=>stage.pivot.getObjectByName(name) as Mesh|undefined).filter((m):m is Mesh=>!!m?.isMesh)
  let measuredTarget:string|null=null
  const clearMeasured=()=>{
   if(!measuredTarget)return
   for(const m of measuredSurfaces){const i=m.morphTargetDictionary?.[measuredTarget];if(i!==undefined&&m.morphTargetInfluences)m.morphTargetInfluences[i]=0}
   measuredTarget=null
  }
  const stopVoice=()=>{voiceGeneration++;if(speechFrame)cancelAnimationFrame(speechFrame);speechFrame=0;voice.stop();draw()}
  const tick=(now:number)=>{
   speechFrame=0
   if(voiceClosed||audio.paused||audio.ended){speechRig.stop();draw();return}
   speechRig.update(now/1000);draw();speechFrame=requestAnimationFrame(tick)
  }
  setVoiceApi({capabilities:speechRig.capabilities,async play(line,emotion,strength,rate,volume){
   stopVoice();clearMeasured();setMeasured(null);const generation=voiceGeneration
   face?.set('Neutral',0);setExpression('Neutral')
   speechRig.emotion(emotion,strength)
   await voice.speak(line,rate,volume)
   if(!voiceClosed&&generation===voiceGeneration)speechFrame=requestAnimationFrame(tick)
  },stop:stopVoice})
  const resize=()=>{
   const w=node.clientWidth,h=node.clientHeight
   if(!w||!h)return
   camera.right=half*Math.max(1,w/h);camera.left=-camera.right
   camera.top=half*Math.max(1,h/w);camera.bottom=-camera.top
   camera.updateProjectionMatrix()
   renderer.setSize(w,h,false)
   draw()
  }
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(resize)
  if(observer)observer.observe(node)
  else window.addEventListener('resize',resize)
  resize()
  const preset=camera.quaternion.clone()
  let focused=false
  const zoom=(point?:Vector2)=>{
   if(!inspectDetail(camera,controls.target,stage.pivot,!focused,point))return
   focused=!focused
   setZoomed(focused)
   draw()
  }
  const tap=inspectionTaps((x,y)=>{
   const rect=canvas.getBoundingClientRect()
   if(!rect.width||!rect.height)return
   zoom(new Vector2(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height))
  })
  const events=['pointerdown','pointermove','pointerup','pointercancel'] as const
  for(const type of events)canvas.addEventListener(type,tap)
  const change=()=>{
   // Touching or pinching the model does not invalidate its photo angle.
   if(preset.angleTo(camera.quaternion)>1e-5)setAngle(null)
   if(focused&&camera.zoom<=1){
    centerInspection(camera,controls.target)
    focused=false
    setZoomed(false)
   }
   draw()
  }
  controls.addEventListener('change',change)
  canvas.addEventListener('webglcontextrestored',resize)
  api.current={
   zoom,
   express:(e,strength)=>{clearMeasured();if(e!=='Neutral')stopVoice();face?.set(e,strength);draw()},
   measure:(target,strength)=>{
    stopVoice();clearMeasured();face?.set('Neutral',0)
    if(!Number.isFinite(strength)||strength<0||strength>1||!measuredSurfaces.length||
      measuredSurfaces.some(m=>m.morphTargetDictionary?.[target]===undefined||!m.morphTargetInfluences))return
    for(const m of measuredSurfaces){const i=m.morphTargetDictionary![target];m.morphTargetInfluences![i]=strength}
    measuredTarget=target;draw()
   },
   view:v=>{
    controls.removeEventListener('change',change)
    controls.reset()
    controls.addEventListener('change',change)
    focused=false
    setZoomed(false)
    half=stage.frame(v)
    setAngle(v)
    resize()
   },
   show:m=>{
    active=m
    draw()
   }
  }
  return()=>{
   api.current=null
   clearMeasured();voiceClosed=true;voiceGeneration++;if(speechFrame)cancelAnimationFrame(speechFrame);voice.dispose();speechRig.dispose()
   observer?.disconnect()
   window.removeEventListener('resize',resize)
   for(const type of events)canvas.removeEventListener(type,tap)
   controls.removeEventListener('change',change)
   canvas.removeEventListener('webglcontextrestored',resize)
   controls.dispose()
   face?.dispose()
   stage.dispose()
   releasePreviewResources(head)
   shape.dispose();solid.dispose();mesh.dispose()
   renderer.dispose();renderer.forceContextLoss()
   canvas.remove()
  }
 },[head])
 useEffect(()=>{api.current?.show(mode)},[head,mode])
 useEffect(()=>{if(measured?.headId===head.uuid)api.current?.measure(measured.target,measured.strength);else api.current?.express(expression,intensity)},[head,expression,intensity,measured])
 return <>
  <div className="tpg-map-tools tpg-map-display" role="group" aria-label="Head map display">
   {modes.map(m=><button key={m} disabled={failed} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m}</button>)}
   <button type="button" disabled={failed} aria-label="Inspect detail at 3×" aria-pressed={zoomed}
    onClick={()=>api.current?.zoom()}>{zoomed?'Fit':'3×'}</button>
   <button disabled={failed} onClick={()=>api.current?.view('Front')}>Reset</button>
  </div>
  <div ref={mount} className="tpg-head-map" hidden={failed}/>
  {!failed&&<div className="tpg-map-tools tpg-map-angles" role="group" aria-label="Head angle">
   {directions.map(view=>{
    const shot=view==='Left'||view==='Right'?photos[view]:undefined
    const retake=capture?.[view].retake
    return <button key={view} aria-label={view} aria-pressed={angle===view} onClick={()=>api.current?.view(view)}
     data-retake={retake?true:undefined} aria-description={retake?'Retake suggested':undefined}>
     {view}{shot&&<span> {shot.degrees}°</span>}
    </button>
   })}
  </div>}
  {!failed&&<div className="tpg-map-tools tpg-map-angles tpg-map-sections" role="group" aria-label="Inspect geometry">
   {inspectionViews(photos).map(view=>
    <button type="button" key={view} aria-pressed={angle===view} onClick={()=>api.current?.view(view)}>{view}</button>
   )}
  </div>}
  {!failed&&check&&<div className="tpg-map-check" aria-live="polite">
   <strong>{angle} · {check.source}</strong>
   <div>{check.detail}</div>
   {check.retake&&<div className="tpg-map-retake">Retake suggested. {check.retake}</div>}
  </div>}
  {!failed&&<div className="tpg-expression-preview" aria-label="Facial expression preview">
   <strong>Facial expression · estimated preview</strong>
   <div className="tpg-map-tools tpg-map-angles" role="group" aria-label="Facial expressions">
    {expressionNames.map(e=><button type="button" key={e} aria-pressed={expression===e} onClick={()=>{setMeasured(null);setExpression(e)}}>{e}</button>)}
   </div>
   <label>Expression intensity <input type="range" aria-label="Expression intensity" min="0" max="1" step=".05"
    value={intensity} onChange={e=>setIntensity(Number(e.target.value))} disabled={expression==='Neutral'}/></label>
   <small>Expressions are estimated from the neutral scan. Supported named shapes persist in new GLBs; the default pose remains neutral.</small>
  </div>}
  {!failed&&<VoicePreview api={voiceApi}/>}
  {!failed&&<ExpressionEvidencePanel head={head} onPreview={(target,strength)=>{setExpression('Neutral');setMeasured({target,strength,headId:head.uuid})}} onClear={()=>setMeasured(null)}/>}
  {!failed&&<OralReferencePanel key={head.uuid}/>}
  <small>{failed?'Head viewer unavailable. You can still try the body preview.':'Double-tap a detail for 3×. Tap twice again to fit. Drag to rotate or pinch to zoom. Hidden areas are estimated.'}</small>
 </>
}
