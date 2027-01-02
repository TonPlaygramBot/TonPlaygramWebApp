import {BufferGeometry,Float32BufferAttribute,Box3,Sphere,type Object3D,type SkinnedMesh} from 'three'

/** A deliberately limited local rig for the exact canonical original Turi
 * head c99d2b79. The captured lip mesh is closed and non-manifold. There
 * are NO open-mouth targets, jaw joints, dental contact or full eye blinks.
 * Preserve the original source URL, texture, skin weights and body skeleton. */
export const TURI_FACE_TARGETS=['browInnerUp','browDownLeft','browDownRight','mouthSmileLeft','mouthSmileRight','eyeSquintLeft','eyeSquintRight','mouthPucker','mouthPressLeft','mouthPressRight'] as const
export const TURI_FACE_SIDECAR='/assets/character-voice/turi-face-rig.bin'
const VERTICES=130154,INDICES=288306,MAX_BYTES=2*1024*1024
const SIDECAR_BYTES=185806,SIDECAR_SHA='466856319a98136b08a6a3862482310bc2d5045e53c0ddb9d269ef06e29b4b3a'
const fingerprint=[
 [0,-.000676691241,1.704595208168,-.114845372736],
 [199,-.002143847523,1.736017942429,-.085992470384],
 [4201,.007931129076,1.660702466965,-.131141126156],
 [16001,.022416513413,1.736073613167,-.060317710042],
 [40001,.059341479093,1.527912497520,.064859405160],
 [70001,-.015201375820,1.698674798012,-.109052792192],
 [100001,-.048147037625,1.506724476814,.048590760678],
 [130153,-.056617647409,1.612647056580,.052726127207]
] as const
const geometries=new WeakMap<BufferGeometry,BufferGeometry>()
let cached:ArrayBuffer|undefined
export type TuriFaceRigReport={targets:string[];closedMouthOnly:true;cpuMorphBytes:number;estimatedGpuMorphBytes:number;sidecarBytes:number}
export function findCanonicalTuriHead(root:Object3D){
 let match:SkinnedMesh|undefined,count=0
 root.traverse(node=>{
  const m=node as SkinnedMesh
  if(!m.isSkinnedMesh||Array.isArray(m.material)||m.material?.name!=='Turi multi-view head')return
  const p=m.geometry.getAttribute('position')
  if(p?.count!==VERTICES||p.itemSize!==3||m.geometry.index?.count!==INDICES||
    m.geometry.getAttribute('skinIndex')?.count!==VERTICES||m.geometry.getAttribute('skinWeight')?.count!==VERTICES)return
  if(fingerprint.some(([i,x,y,z])=>Math.max(Math.abs(p.getX(i)-x),Math.abs(p.getY(i)-y),Math.abs(p.getZ(i)-z))>2e-7))return
  match=m;count++
 })
 return count===1?match:undefined
}
type Descriptor={name:string;count:number;indices:number;deltas:number}
/** Validate the entire sparse payload before allocating dense Three.js morph
 * attributes. The canonical head alone gets these identity-specific offsets. */
export function decodeTuriFaceSidecar(bytes:ArrayBuffer){
 if(bytes.byteLength<16||bytes.byteLength>MAX_BYTES)throw Error('Invalid Turi facial-rig sidecar size.')
 const v=new DataView(bytes)
 if(v.getUint32(0,true)!==0x46475054||v.getUint16(4,true)!==1||
   v.getUint16(6,true)!==TURI_FACE_TARGETS.length||v.getUint32(8,true)!==VERTICES||v.getUint32(12,true)!==INDICES)
  throw Error('Turi facial-rig sidecar version does not match canonical geometry.')
 const descriptors:Descriptor[]=[];let offset=16
 for(let i=0;i<TURI_FACE_TARGETS.length;i++){
  if(offset+8>bytes.byteLength||v.getUint16(offset,true)!==i||v.getUint16(offset+2,true)!==0)throw Error('Invalid Turi target header.')
  const count=v.getUint32(offset+4,true),indices=offset+8,deltas=indices+4*count,end=deltas+6*count
  if(count<1||count>25000||end>bytes.byteLength)throw Error('Invalid sparse Turi target count.')
  let previous=-1
  for(let j=0;j<count;j++){
   const vertex=v.getUint32(indices+4*j,true)
   if(vertex>=VERTICES||vertex<=previous)throw Error('Invalid sparse Turi target index.')
   previous=vertex
   let nonzero=false
   for(let c=0;c<3;c++){const value=v.getInt16(deltas+6*j+2*c,true);if(Math.abs(value)>6000)throw Error('Turi target exceeds safe displacement.');nonzero||=value!==0}
   if(!nonzero)throw Error('Unexpected zero sparse Turi target.')
  }
  descriptors.push({name:TURI_FACE_TARGETS[i],count,indices,deltas});offset=end
 }
 if(offset!==bytes.byteLength)throw Error('Unexpected Turi facial-rig sidecar data.')
 return descriptors.map(d=>{
  const data=new Float32Array(VERTICES*3)
  for(let j=0;j<d.count;j++){const i=v.getUint32(d.indices+4*j,true);for(let c=0;c<3;c++)data[3*i+c]=v.getInt16(d.deltas+6*j+2*c,true)*1e-6}
  const target=new Float32BufferAttribute(data,3);target.name=d.name;return target
 })
}
function report(bytes:number):TuriFaceRigReport{return {targets:[...TURI_FACE_TARGETS],closedMouthOnly:true,cpuMorphBytes:VERTICES*TURI_FACE_TARGETS.length*3*4,estimatedGpuMorphBytes:VERTICES*TURI_FACE_TARGETS.length*4*4,sidecarBytes:bytes}}
export function installTuriFaceFromBuffer(root:Object3D,bytes:ArrayBuffer):TuriFaceRigReport|null{
 const head=findCanonicalTuriHead(root);if(!head)return null
 const original=head.geometry
 if(original.userData.turiFaceRig==='c99d2b79-v1'&&TURI_FACE_TARGETS.every(n=>head.morphTargetDictionary?.[n]!==undefined))return report(bytes.byteLength)
 // Never overwrite pre-existing authored morphs.
 if(head.morphTargetDictionary&&Object.keys(head.morphTargetDictionary).length)return null
 let g=geometries.get(original)
 if(!g){
  const morphs=decodeTuriFaceSidecar(bytes)
  // Share the canonical immutable vertex, UV, normal and skin-weight
  // attributes; only named morph buffers are new. No copied base geometry.
  g=new BufferGeometry()
  g.name=original.name;g.userData={...original.userData,turiFaceRig:'c99d2b79-v1'}
  for(const [name,attribute] of Object.entries(original.attributes))g.setAttribute(name,attribute)
  g.setIndex(original.index)
  for(const group of original.groups)g.addGroup(group.start,group.count,group.materialIndex)
  g.setDrawRange(original.drawRange.start,original.drawRange.count)
  g.morphAttributes.position=morphs;g.morphTargetsRelative=true
  const box=original.boundingBox?.clone()??new Box3().setFromBufferAttribute(original.getAttribute('position') as Float32BufferAttribute)
  box.expandByScalar(.006);g.boundingBox=box
  g.boundingSphere=original.boundingSphere?.clone()??box.getBoundingSphere(new Sphere())
  g.boundingSphere.radius+=.006
  geometries.set(original,g)
 }
 head.geometry=g;head.updateMorphTargets()
 return report(bytes.byteLength)
}
/** Fetch and verify in parallel with the known Turi body. Keep the bytes
 * private until the actual head passes fingerprint and geometry checks. */
export async function prepareTuriFace(signal?:AbortSignal){
 if(signal?.aborted)throw new DOMException('Turi face load cancelled.','AbortError')
 let bytes=cached
 if(!bytes){
  const r=await fetch(TURI_FACE_SIDECAR,{credentials:'same-origin',cache:'force-cache',signal})
  if(!r.ok)throw Error('Local Turi facial rig is unavailable.')
  const length=Number(r.headers.get('content-length'));if(Number.isFinite(length)&&length>MAX_BYTES)throw Error('Turi facial rig exceeds the sidecar budget.')
  const data=await r.arrayBuffer();if(data.byteLength!==SIDECAR_BYTES)throw Error('Local Turi facial-rig sidecar size is not canonical.')
  if(globalThis.crypto?.subtle){const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');if(digest!==SIDECAR_SHA)throw Error('Local Turi facial-rig sidecar checksum mismatch.')}
  bytes=data
 }
 const verified=bytes
 return (root:Object3D)=>{
  if(signal?.aborted)throw new DOMException('Turi face load cancelled.','AbortError')
  // Parse+install first; only a validated sidecar enters the shared cache.
  const result=installTuriFaceFromBuffer(root,verified)
  if(result)cached=verified
  return result
 }
}
export async function installTuriFacialRig(root:Object3D,signal?:AbortSignal):Promise<TuriFaceRigReport|null>{
 if(!findCanonicalTuriHead(root))return null
 return (await prepareTuriFace(signal))(root)
}
