import type {Mesh,Object3D} from 'three'
import {installTuriOralSlit} from './turiOralSlit'
import {prepareTuriFace,findCanonicalTuriHead,type TuriFaceRigReport} from './turiFacialRig'

/** Only start early when the local Career body request is canonical.
 * A failed or cancelled fetch must settle even before the GLB is ready. */
export function stageTuriFacialRig(owner?:AbortSignal){
 const controller=new AbortController(),cancel=()=>controller.abort()
 const stopped=new Promise<null>(resolve=>controller.signal.addEventListener('abort',()=>{
  owner?.removeEventListener('abort',cancel)
  resolve(null)
 },{once:true}))
 if(owner?.aborted)cancel()
 else owner?.addEventListener('abort',cancel,{once:true})
 const ready=Promise.race([stopped,prepareTuriFace(controller.signal).catch(()=>null)])
 async function install(root:Object3D){
  // The original 2.5 s allowance starts when the body is ready. A slow
  // GLB must not consume the rig's budget on mobile connections.
  const timer=setTimeout(cancel,2500)
  try{
   if(controller.signal.aborted||!findCanonicalTuriHead(root))return null
   const apply=await ready
   if(!apply||controller.signal.aborted)return null
   return finishTuriFace(root,apply(root))
  }catch{return null}
  finally{clearTimeout(timer);cancel()}
 }
 return {install,cancel}
}

/** Preview has no verified identity until the model is parsed. */
export async function tryInstallTuriFacialRig(root:Object3D,owner?:AbortSignal){
 if(owner?.aborted||!findCanonicalTuriHead(root))return null
 return stageTuriFacialRig(owner).install(root)
}

function finishTuriFace(root:Object3D,result:TuriFaceRigReport|null):(Omit<TuriFaceRigReport,'closedMouthOnly'>&{closedMouthOnly:boolean})|null{
  if(!result)return null
  const head=findCanonicalTuriHead(root)
  if(head)try{
   if(installTuriOralSlit(head)){
    let cpuMorphBytes=0,estimatedGpuMorphBytes=0
    head.traverse(node=>{
     const mesh=node as Mesh
     if(!mesh.isMesh)return
     for(const attribute of mesh.geometry.morphAttributes.position??[]){
      cpuMorphBytes+=attribute.array.byteLength
      estimatedGpuMorphBytes+=attribute.count*16
     }
    })
    return {...result,targets:[...result.targets,'jawOpen'],closedMouthOnly:false,cpuMorphBytes,estimatedGpuMorphBytes}
   }
  }catch{/* Keep the validated closed-lip Turi if oral geometry fails. */}
  return result
}
