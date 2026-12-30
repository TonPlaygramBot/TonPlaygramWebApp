import {useEffect,useMemo,useRef,useState} from 'react'
import {BODY_DIRECTIONS,reviewBodySilhouettes,type BodyDirection,type BodyMasks,type BodySilhouetteReview} from './bodySilhouette'
import {bodyPhotoMask} from './bodyPhotoMask'
import {reviewDenseReference} from './denseReference'
import {decodePhoto} from './scan'
const labels={front:'Front',right:'Right side',back:'Back',left:'Left side'}
const reasons:Record<string,string>={
 'missing-view':'Missing photo','invalid-mask':'Unusable outline','empty-mask':'No silhouette found',
 'insufficient-resolution':'Move closer while keeping head and feet visible','clipped-outline':'Fit the full body inside the photo',
 'fragmented-outline':'Use one person and a plain contrasting background','implausible-outline':'Retake with a full-body pose',
 'ambiguous-band':'Separated arms or an unclear outline','inconsistent-opposite-views':'Opposite views disagree; retake in the same pose'
}
export default function BodyCoverageReview({enabled}:{enabled:boolean}){
 const masks=useRef<BodyMasks>({}),revision=useRef(0),mounted=useRef(true)
 const [open,setOpen]=useState(false),[processing,setProcessing]=useState<BodyDirection|null>(null)
 const [errors,setErrors]=useState<Partial<Record<BodyDirection,string>>>({})
 const [review,setReview]=useState<BodySilhouetteReview>(()=>reviewBodySilhouettes({}))
 function clear(){
  revision.current++;masks.current={};setReview(reviewBodySilhouettes({}));setErrors({});setProcessing(null)
 }
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;revision.current++;masks.current={}}},[])
 useEffect(()=>{if(!enabled||!open)clear()},[enabled,open])
 async function check(direction:BodyDirection,file:File){
  const ticket=++revision.current
  setProcessing(direction);setErrors(old=>({...old,[direction]:undefined}))
  // A retake always replaces the previous observation, including on failure.
  delete masks.current[direction]
  setReview(reviewBodySilhouettes(masks.current))
  let canvas:HTMLCanvasElement|undefined
  try{
   canvas=await decodePhoto(file,640)
   if(!mounted.current||ticket!==revision.current)return
   const pixels=canvas.getContext('2d',{willReadFrequently:true})!.getImageData(0,0,canvas.width,canvas.height)
   const mask=bodyPhotoMask(pixels.data,canvas.width,canvas.height)
   pixels.data.fill(0)
   if(!mask)throw Error('Use a single, plain contrasting wall and leave space around the whole body.')
   masks.current[direction]=mask
   setReview(reviewBodySilhouettes(masks.current))
  }catch(e){if(mounted.current&&ticket===revision.current)setErrors(old=>({...old,[direction]:e instanceof Error?e.message:'Photo could not be reviewed.'}))}
  finally{
   if(canvas)canvas.width=canvas.height=1
   if(mounted.current&&ticket===revision.current)setProcessing(null)
  }
 }
 const observations=review.stations.flatMap(s=>[s.width,s.depth])
 const good=observations.filter(v=>v.status==='observed').length
 const dense=useMemo(()=>reviewDenseReference(masks.current),[review])
 return <details className="tpg-body-coverage" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>Body 360° capture review · optional</summary>
  {open&&<>
   <p>Use four full-body photos in the same relaxed pose. Turn around without changing clothing or camera distance. Keep your head, hands and feet visible with space around you. This checks projected clothing outlines, not anatomical measurements or a full 3D body scan.</p>
   {!enabled&&<small>Confirm that these are your own photos above to enable review.</small>}
   <div className="tpg-body-coverage-grid">{BODY_DIRECTIONS.map(direction=>{
    const view=review.views[direction]
    return <label key={direction}><strong>{labels[direction]}</strong>
     <input type="file" accept="image/*" aria-label={'Body '+labels[direction]} disabled={!enabled||!!processing}
      onChange={e=>{const f=e.currentTarget.files?.[0];if(f)void check(direction,f);e.currentTarget.value=''}}/>
     <span className="tpg-body-coverage-status">{processing===direction?'Checking locally…':errors[direction]??(view.status==='usable'?'Outline reviewed':reasons[view.reason??'missing-view'])}</span>
    </label>
   })}</div>
   <p role="status">{dense.contourPoints} projected contour edge samples; {dense.pairedWidths} coherent torso widths and {dense.pairedDepths} side depths. {good} / 8 baseline paired measurements supported. {review.completeProjectionReview?'Four-view projection review complete. Body mesh is not yet reconstructed.':'Missing or conflicting details will remain unmeasured.'}</p>
   {dense.contourPoints>0&&<div className="tpg-body-coverage-grid" aria-label="Observed projected body contour points">
   {BODY_DIRECTIONS.map(direction=><div key={direction}><strong>{labels[direction]}</strong><svg viewBox="-.5 0 1 1" role="img" aria-label={labels[direction]+' measured silhouette edges'} style={{display:'block',width:'100%',maxHeight:160,background:'#17283c',borderRadius:8}}>
     {dense.views[direction].flatMap((station,i)=>station.boundary.map((x,j)=><circle key={i+':'+j} cx={x} cy={station.at} r=".006" fill="#9be6ff"/>))}
    </svg></div>)}
  </div>}
  {good>0&&<div className="tpg-body-coverage-status">
    {review.stations.map(s=><div key={s.station}>At {Math.round(s.station*100)}% down the silhouette: width {s.width.status==='observed'?Math.round(s.width.ratio*100)+'% of height':'unmeasured'}, depth {s.depth.status==='observed'?Math.round(s.depth.ratio*100)+'%':'unmeasured'}</div>)}
   </div>}
   <button type="button" onClick={clear}>Clear body review</button>
   <small>Photos and review masks stay in temporary device memory; nothing is saved or uploaded.</small>
  </>}
 </details>
}
