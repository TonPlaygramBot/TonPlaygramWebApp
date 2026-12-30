import {Color,MathUtils,RepeatWrapping,SRGBColorSpace} from 'three'
import type {BufferGeometry,DataTexture,Mesh,MeshStandardMaterial,Texture} from 'three'

const sides=48
type Bytes=Uint8Array|Uint8ClampedArray
type Raster=HTMLCanvasElement|HTMLImageElement|ImageBitmap|{width:number,height:number,data:Bytes}

// CanvasTexture stores the preview upright. GLTFExporter flips that image
// when saving, so the reloaded map and the preview use opposite V conventions.
function ring(map:Texture,geometry:BufferGeometry,start:number){
 const uv=geometry.getAttribute('uv'),image=map.image as Raster
 if(!uv||uv.count<start+sides||!image)return
 const {width,height}=image
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)return
 const repeat=map.wrapS===RepeatWrapping
 const points=Array.from({length:sides},(_,i)=>{
  const u=uv.getX(start+i),v=uv.getY(start+i)
  const x=(repeat?u-Math.floor(u):u)*width-.5
  return {x:repeat?x:MathUtils.clamp(x,0,width-1),y:MathUtils.clamp((map.flipY?1-v:v)*height-.5,0,height-1)}
 })
 if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return
 // The neck atlas already has byte data. For the scalp, read only the
 // rectangle covered by the ring, once during attachment.
 let data:Bytes,left=0,top=0,pitch=width
 if('data' in image){
  data=image.data
  if(!(data instanceof Uint8Array||data instanceof Uint8ClampedArray)||data.length!==4*width*height)return
 }else{
  left=Math.floor(Math.min(...points.map(p=>p.x)))
  top=Math.floor(Math.min(...points.map(p=>p.y)))
  pitch=Math.ceil(Math.max(...points.map(p=>p.x)))-left+1
  const rows=Math.ceil(Math.max(...points.map(p=>p.y)))-top+1
  if(left<0||left+pitch>width||pitch*rows>512*512)return
  let temp:HTMLCanvasElement|undefined
  try{
   if('getContext' in image){
    const ctx=image.getContext('2d')
    if(!ctx)return
    data=ctx.getImageData(left,top,pitch,rows).data
   }else{
    temp=document.createElement('canvas')
    temp.width=pitch;temp.height=rows
    const ctx=temp.getContext('2d')
    if(!ctx)return
    ctx.drawImage(image,left,top,pitch,rows,0,0,pitch,rows)
    data=ctx.getImageData(0,0,pitch,rows).data
   }
   if(data.length!==4*pitch*rows)return
  }catch{return}
  finally{if(temp)temp.width=temp.height=1}
 }
 // WebGL filters sRGB texels in linear light.
 const tap=(x:number,y:number)=>{
  const col=repeat?(x+width)%width:x
  const i=4*((y-top)*pitch+col-left)
  const c=new Color(data[i]/255,data[i+1]/255,data[i+2]/255)
  return map.colorSpace===SRGBColorSpace?c.convertSRGBToLinear():c
 }
 return points.map(({x,y})=>{
  const a=Math.floor(x),b=Math.floor(y),c=Math.ceil(x),d=Math.ceil(y)
  return tap(a,b).lerp(tap(c,b),x-a).lerp(tap(a,d).lerp(tap(c,d),x-a),y-b)
 })
}

// Match the baked scalp, including its beard and jaw shading. Blend back to
// the existing collar tint over 16 mm, following each column in rest space.
export function matchNeckTint(scalp:Mesh,seamStart:number,neck:BufferGeometry,map:DataTexture|null,stride:number,fadeDistance=.016):void{
 const material=scalp.material as MeshStandardMaterial
 const pos=neck.getAttribute('position'),colors=neck.getAttribute('color')
 if(!material?.map||!pos||!colors||colors.count!==pos.count||!Number.isInteger(seamStart)||seamStart<0)return
 if((stride!==sides&&stride!==sides+1)||pos.count<stride||pos.count%stride!==0)return
 const start=pos.count-stride
 const skin=ring(material.map,scalp.geometry,seamStart),atlas=map&&ring(map,neck,start)
 if(!skin||map&&!atlas)return
 const gain=(v:number,t:number)=>Math.min(4,v/Math.max(.01,t))
 for(let i=0;i<stride;i++){
  const k=i%sides,goal=skin[k].clone().multiply(material.color),base=atlas?.[k]
  if(base)goal.setRGB(gain(goal.r,base.r),gain(goal.g,base.g),gain(goal.b,base.b))
  let distance=0
  for(let j=start+i;j>=0;j-=stride){
   if(j<start)distance+=Math.hypot(pos.getX(j)-pos.getX(j+stride),pos.getY(j)-pos.getY(j+stride),pos.getZ(j)-pos.getZ(j+stride))
   if(!(distance<fadeDistance))break
   const fade=MathUtils.smoothstep(distance,0,fadeDistance)
   colors.setXYZ(j,MathUtils.lerp(goal.r,colors.getX(j),fade),MathUtils.lerp(goal.g,colors.getY(j),fade),MathUtils.lerp(goal.b,colors.getZ(j),fade))
  }
 }
 colors.needsUpdate=true
}
