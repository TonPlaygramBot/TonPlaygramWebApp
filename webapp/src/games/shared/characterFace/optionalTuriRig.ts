import type {Mesh,Object3D} from 'three'
import {installTuriOralSlit} from './turiOralSlit'
import {installTuriFacialRig,findCanonicalTuriHead,type TuriFaceRigReport} from './turiFacialRig'

/** Optional local enhancement, never a blocker for the approved original
 * model. Keep it within the existing actor load lifecycle and a short budget. */
export async function tryInstallTuriFacialRig(root:Object3D,owner?:AbortSignal):Promise<(Omit<TuriFaceRigReport,'closedMouthOnly'>&{closedMouthOnly:boolean})|null>{
 if(owner?.aborted)return null
 const controller=new AbortController(),cancel=()=>controller.abort()
 owner?.addEventListener('abort',cancel,{once:true})
 const timer=setTimeout(cancel,2500)
 try{
  const result=await installTuriFacialRig(root,controller.signal)
  if(!result||controller.signal.aborted)return result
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
 catch{return null}
 finally{clearTimeout(timer);owner?.removeEventListener('abort',cancel)}
}
