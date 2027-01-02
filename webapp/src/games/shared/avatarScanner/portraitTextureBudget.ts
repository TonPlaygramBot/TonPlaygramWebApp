import {CanvasTexture,Mesh,Texture,type Group} from 'three'
// This in-memory marker is issued only when the local scanner creates its
// observed portrait atlas. A texture name, imported GLB or userData cannot
// assert that extra source samples were observed.
const observedPortraits=new WeakMap<Texture,number>()
export function markObservedPortrait(texture:Texture,observedPixels:number){
 if(texture instanceof CanvasTexture&&Number.isFinite(observedPixels)&&observedPixels>1024&&
   texture.image?.width===2048&&texture.image?.height===2048)observedPortraits.set(texture,observedPixels)
}
export function canKeepObservedPortrait(head:Group):boolean{
 let portrait:Texture|undefined,eligible=true
 const maps=new Set<Texture>()
 head.traverseVisible(n=>{
  if(!(n instanceof Mesh))return
  for(const material of Array.isArray(n.material)?n.material:[n.material]){
   if(!material.visible)continue
   for(const value of Object.values(material))if(value instanceof Texture)maps.add(value)
   const map='map'in material?material.map:undefined
   if(n.name==='Portrait'&&map instanceof Texture&&observedPortraits.has(map)){
    if(portrait&&portrait!==map)eligible=false
    portrait=map
   }
  }
 })
 if(!eligible||!portrait)return false
 for(const t of maps){
  // Texture.image is unknown. Treat dimensions as candidates until both
  // pass the integer checks below, including absent and non-image inputs.
  const {width,height}=(t.image??{}) as Record<string,number>
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)return false
  if(t===portrait){if(width!==2048||height!==2048)return false}
  else if(width>1024||height>1024)return false
 }
 return true
}
// Let the original fixed-limit exporter remain the fallback. Any failed
// attempt is discarded before retry; no extra photo, assets or output files.
export async function budgetedHeadBytes(
 highResolution:boolean,encode:(maxTextureSize:number)=>Promise<unknown>,validate:(bytes:ArrayBuffer)=>void
):Promise<ArrayBuffer>{
 const attempt=async(limit:number)=>{
  const bytes=await encode(limit)
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>8*1024*1024)throw Error('Avatar exceeds the local mobile budget.')
  validate(bytes)
  return bytes
 }
 if(highResolution){try{return await attempt(2048)}catch{/* exact original cap fallback */}}
 return attempt(1024)
}
