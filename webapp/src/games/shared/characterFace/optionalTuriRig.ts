import type {Object3D} from 'three'
import {installTuriFacialRig,type TuriFaceRigReport} from './turiFacialRig'

/** Optional local enhancement, never a blocker for the approved original
 * model. Keep it within the existing actor load lifecycle and a short budget. */
export async function tryInstallTuriFacialRig(root:Object3D,owner?:AbortSignal):Promise<TuriFaceRigReport|null>{
 if(owner?.aborted)return null
 const controller=new AbortController(),cancel=()=>controller.abort()
 owner?.addEventListener('abort',cancel,{once:true})
 const timer=setTimeout(cancel,2500)
 try{return await installTuriFacialRig(root,controller.signal)}
 catch{return null}
 finally{clearTimeout(timer);owner?.removeEventListener('abort',cancel)}
}
