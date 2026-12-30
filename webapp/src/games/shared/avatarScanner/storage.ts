import { avatarBody } from './bodies'
import {validateTorsoFitProfile,type TorsoFitProfile} from './torsoFitProfile'
/** Private, device-local custom avatar. No photo, head or biometric data in public profile, analytics or multiplayer messages. */
const DB='tpg-private-avatar-v1', STORE='heads'
const MAX=8*1024*1024
export type AvatarRecord={blob:Blob;outfit:string;body?:string;enabled:boolean;torsoFit?:TorsoFitProfile}
export function avatarScope(expected?:string|null):string|null{
 try {
  const id=localStorage.getItem('accountId'), owner=localStorage.getItem('accountOwnerKey')
  if(!id||!owner||! /^(telegram|google|ton):[^\s]+$/.test(owner)||expected&&id!==expected)return null
  return JSON.stringify([owner,id])
 } catch {return null}
}
function openDB():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(DB,1)
  r.onupgradeneeded=()=>r.result.createObjectStore(STORE)
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>resolve(r.result)
 })
}
async function transaction<T>(mode:IDBTransactionMode,run:(s:IDBObjectStore)=>IDBRequest):Promise<T>{
 const db=await openDB()
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),req=run(tx.objectStore(STORE))
  let result:T
  req.onsuccess=()=>{result=req.result}
  tx.oncomplete=()=>resolve(result)
  tx.onabort=tx.onerror=()=>reject(tx.error||req.error)
 })}finally{db.close()}
}
export async function readAvatar(scope:string):Promise<AvatarRecord|null>{
 if(scope!==avatarScope())return null
 const data=await transaction<AvatarRecord|undefined>('readonly',s=>s.get(scope))
 if(scope!==avatarScope()||!data||!(data.blob instanceof Blob)||data.blob.size<20||data.blob.size>MAX)return null
 const body=avatarBody(data.body).id
 const fit=validateTorsoFitProfile(data.torsoFit,body)
 // A malformed/newer/mismatched fitting record must not discard the user's
 // valid legacy head. Unknown fields (including source photos) are ignored.
 const torsoFit=fit&&data.blob.size+JSON.stringify(fit).length<=MAX?fit:undefined
 return {blob:data.blob,outfit:data.outfit,enabled:data.enabled===true,body,...(torsoFit?{torsoFit}:{})}
}
export async function saveAvatarHead(scope:string,record:AvatarRecord){
 if(scope!==avatarScope()||!(record.blob instanceof Blob)||record.blob.size<20||record.blob.size>MAX)throw Error('Avatar not saved: account or file changed.')
 const body=avatarBody(record.body).id,torsoFit=validateTorsoFitProfile(record.torsoFit,body)
 if(record.torsoFit&&!torsoFit)throw Error('Avatar not saved: the torso fit does not match this body.')
 if(torsoFit&&record.blob.size+JSON.stringify(torsoFit).length>MAX)throw Error('Avatar not saved: head and torso fit exceed 8 MiB.')
 // Only known fields; never serialize any raw photo, dense silhouette or
 // the downloadable full avatar. The head-only legacy record remains valid.
 await transaction('readwrite',s=>s.put({blob:record.blob,outfit:record.outfit,body,enabled:record.enabled===true,...(torsoFit?{torsoFit}:{})},scope))
}
export async function removeAvatarHead(scope:string){
 if(scope!==avatarScope())throw Error('Account changed.')
 await transaction('readwrite',s=>s.delete(scope))
}
