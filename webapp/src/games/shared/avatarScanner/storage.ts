import { avatarBody } from './bodies'
/** Private, device-local custom avatar. No photo, head or biometric data in public profile, analytics or multiplayer messages. */
const DB='tpg-private-avatar-v1', STORE='heads'
const MAX=8*1024*1024
export type AvatarRecord={blob:Blob;outfit:string;body?:string;enabled:boolean}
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
 return {...data,body:avatarBody(data.body).id}
}
export async function saveAvatarHead(scope:string,record:AvatarRecord){
 if(scope!==avatarScope()||!(record.blob instanceof Blob)||record.blob.size<20||record.blob.size>MAX)throw Error('Avatar not saved: account or file changed.')
 await transaction('readwrite',s=>s.put({...record,body:avatarBody(record.body).id},scope))
}
export async function removeAvatarHead(scope:string){
 if(scope!==avatarScope())throw Error('Account changed.')
 await transaction('readwrite',s=>s.delete(scope))
}
