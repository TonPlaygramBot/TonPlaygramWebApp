import { SkinnedMesh, type Object3D, type Skeleton } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { fitAvatarTorso, type BodyFitReport, type TorsoReference } from './bodyReferenceFit'

const none=():BodyFitReport=>({applied:false,estimated:true,release() {}})
/** Reproduce the same fit at any camera angle or animation frame. Fit a
 * disposable skeleton clone in its canonical rest frame, then transfer only
 * an owned geometry clone to the matching private actor. Do not alter live
 * bones, transforms, skin weights or shared model resources. */
export function fitOwnedAvatarTorso(actor:Object3D,reference:TorsoReference|null):BodyFitReport {
 if(!reference)return none()
 let stage:Object3D|undefined,report:BodyFitReport|undefined
 const stageSkeletons=new Set<Skeleton>()
 try{
  const live:SkinnedMesh[]=[]
  actor.traverse(n=>{const m=n as SkinnedMesh;if(m.isSkinnedMesh)live.push(m)})
  if(!live.length)return none()
  stage=clone(actor)
  stage.position.set(0,0,0);stage.quaternion.identity();stage.scale.setScalar(1);stage.visible=true;stage.matrixAutoUpdate=true;stage.updateMatrix()
  const originals=new Set(live.map(m=>m.skeleton))
  const copies:SkinnedMesh[]=[]
  stage.traverse(n=>{const m=n as SkinnedMesh;if(m.isSkinnedMesh){copies.push(m);if(!originals.has(m.skeleton))stageSkeletons.add(m.skeleton)}})
  if(copies.length!==live.length||copies.some((m,i)=>m.geometry!==live[i].geometry||originals.has(m.skeleton)))return none()
  // SkeletonUtils creates owned skeletons. Fail closed if any clone retained
  // an original live bone (e.g. an invalid regular Object3D clone).
  const liveBones=new Set(live.flatMap(m=>m.skeleton.bones))
  if(copies.some(m=>m.skeleton.bones.some(b=>liveBones.has(b))))return none()
  stage.updateMatrixWorld(true)
  for(const s of stageSkeletons)s.pose()
  stage.updateMatrixWorld(true)
  report=fitAvatarTorso(stage,reference)
  if(!report.applied)return none()
  const changed=copies.flatMap((m,i)=>m.geometry!==live[i].geometry?[i]:[])
  if(changed.length!==1)return none()
  const i=changed[0],target=live[i],source=target.geometry,fit=copies[i].geometry
  if(fit.getAttribute('position').count!==source.getAttribute('position').count||fit.index?.count!==source.index?.count)return none()
  const owned=fit.clone()
  // computeVertexNormals can leave isolated/degenerate vertices at zero.
  // The original asset's quantized normals are decoded via BufferAttribute
  // getters. Restore a finite normalized source normal only if a fit created
  // a zero/invalid normal; never write into shared source attributes.
  const a=source.getAttribute('normal'),b=owned.getAttribute('normal')
  if(!a||!b||a.count!==b.count){owned.dispose();return none()}
  for(let j=0;j<b.count;j++){
   const x=b.getX(j),y=b.getY(j),z=b.getZ(j),length=Math.hypot(x,y,z)
   if(Number.isFinite(length)&&length>1e-7)continue
   const sx=a.getX(j),sy=a.getY(j),sz=a.getZ(j),sl=Math.hypot(sx,sy,sz)
   if(Number.isFinite(sl)&&sl>1e-7)b.setXYZ(j,sx/sl,sy/sl,sz/sl)
   else if(!Number.isFinite(length)){owned.dispose();return none()}
  }
  b.needsUpdate=true
  target.geometry=owned
  let released=false
  return {...report,release(){
   if(released)return;released=true
   if(target.geometry===owned)target.geometry=source
   owned.dispose()
  }}
 }catch{return none()}
 finally{
  report?.release()
  for(const s of stageSkeletons)s.dispose()
 }
}
