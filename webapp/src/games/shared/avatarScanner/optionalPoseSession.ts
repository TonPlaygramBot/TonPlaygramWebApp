/** Optional body-pose evidence must never hold the base silhouette review open
 * while its model or WASM download is pending. This bounds async waiting only;
 * synchronous inference still runs on the current thread. */
export const POSE_INIT_DEADLINE_MS=5000
export function closeOptionalPose(session:{close:()=>void}|undefined){
 try{session?.close()}catch{/* optional cleanup cannot invalidate base scan */}
}
export async function optionalPoseSession<T extends {close:()=>void}>(
 layout:string,start:()=>Promise<T>,deadlineMs=POSE_INIT_DEADLINE_MS
):Promise<T|undefined>{
 if(layout!=='aiSheetComplete')return undefined
 return new Promise(resolve=>{
  let settled=false
  const finish=(session?:T)=>{
   if(settled){if(session)closeOptionalPose(session);return}
   settled=true;clearTimeout(timer);resolve(session)
  }
  const timer=setTimeout(()=>finish(),deadlineMs)
  // A late resolution owns a session that nobody uses; close it exactly once.
  // A late rejection is handled, not surfaced as an unhandled rejection.
  Promise.resolve().then(()=>start()).then(session=>finish(session),()=>finish())
 })
}
