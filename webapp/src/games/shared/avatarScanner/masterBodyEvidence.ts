// Extra views provide projected clothed silhouette evidence only. No image
// identity, camera calibration, anatomical inference or 36-view rig fitting.
import {MASTER_BODY_VIEWS,masterTileBounds,withMasterReferenceImage} from './masterReference'
import {bodyPhotoMask} from './bodyPhotoMask'
import {reviewDenseReference,type DenseStation,type DensePair} from './denseReference'
import {reviewBodySilhouettes,type BodyMask,type BodyMasks,type BodyDirection} from './bodySilhouette'
export type BodyViewEvidence={
 angle:number;elevation:'waist'|'elevated'|'lowered';status:'reviewed'|'unusable'
 contourPoints:number;observedStations:number;contours:DenseStation[];reason?:string
}
export type MasterBodyEvidence={
 views:BodyViewEvidence[];usableViews:number;contourPoints:number
 cardinalPairedWidths:number;cardinalPairedDepths:number;cardinalStations:DensePair[]
}
type ViewLabel=Pick<BodyViewEvidence,'angle'|'elevation'>
export function measureFullBodyView(mask:BodyMask|null,label:ViewLabel):BodyViewEvidence{
 if(!mask)return {...label,status:'unusable',contourPoints:0,observedStations:0,contours:[],reason:'background-or-resolution'}
 const quality=reviewBodySilhouettes({front:mask}).views.front
 if(quality.status!=='usable')return {...label,status:'unusable',contourPoints:0,observedStations:0,contours:[],reason:quality.reason}
 const review=reviewDenseReference({front:mask})
 const contours=review.views.front.filter(s=>s.edges>0)
 return {...label,status:contours.length?'reviewed':'unusable',contourPoints:review.contourPoints,observedStations:contours.length,contours,reason:contours.length?undefined:'insufficient-stable-contours'}
}
export async function reviewFullBodyMaster(file:Blob,progress:(message:string)=>void=()=>{},signal?:AbortSignal):Promise<MasterBodyEvidence>{
 const checkpoint=()=>{if(signal?.aborted)throw Error('Body reference review cancelled.')}
 return withMasterReferenceImage(file,signal,async image=>{
  const views:BodyViewEvidence[]=[],cardinals:BodyMasks={}
  try{
   for(const [i,label] of MASTER_BODY_VIEWS.entries()){
    checkpoint();progress('Checking full-body view '+(i+1)+' of 36…')
    const {x,y,w,h}=masterTileBounds(image.naturalWidth,image.naturalHeight,i),scale=Math.min(1,640/Math.max(w,h))
    const tile=document.createElement('canvas')
    tile.width=Math.max(1,Math.floor(w*scale));tile.height=Math.max(1,Math.floor(h*scale))
    let pixels:ImageData|undefined,mask:BodyMask|null=null,keep=false
    try{
     const ctx=tile.getContext('2d',{willReadFrequently:true})
     if(!ctx)throw Error('Canvas unavailable')
     // Crop directly from the native image, downsample only this analysis tile.
     ctx.drawImage(image,x,y,w,h,0,0,tile.width,tile.height)
     await new Promise(r=>setTimeout(r,0));checkpoint()
     pixels=ctx.getImageData(0,0,tile.width,tile.height)
     mask=bodyPhotoMask(pixels.data,tile.width,tile.height)
     views.push(measureFullBodyView(mask,label))
     const dir=({0:'front',90:'left',180:'back',270:'right'} as Record<number,BodyDirection>)[label.angle]
     if(mask&&label.elevation==='waist'&&dir){cardinals[dir]=mask;keep=true}
    }catch(e){checkpoint();views.push(measureFullBodyView(null,label))}
    finally{pixels?.data.fill(0);if(!keep)mask?.data.fill(0);tile.width=tile.height=1}
   }
   checkpoint()
   const cardinal=reviewDenseReference(cardinals)
   return {views,usableViews:views.filter(v=>v.status==='reviewed').length,contourPoints:views.reduce((sum,v)=>sum+v.contourPoints,0),
    cardinalPairedWidths:cardinal.pairedWidths,cardinalPairedDepths:cardinal.pairedDepths,cardinalStations:cardinal.paired}
  }finally{for(const mask of Object.values(cardinals))mask.data.fill(0)}
 })
}
