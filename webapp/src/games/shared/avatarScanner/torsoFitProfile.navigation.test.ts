// @vitest-environment node
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import 'fake-indexeddb/auto'
import {Group} from 'three'
import {avatarScope,readAvatar,removeAvatarHead,saveAvatarHead} from './storage'
import {careerTorsoReference,makeTorsoFitProfile,rememberCareerTorsoFit,restoreTorsoFitReference,validateTorsoFitProfile} from './torsoFitProfile'
import type {TorsoReference} from './bodyReferenceFit'
const ref:TorsoReference={source:'generated-front-back',spans:[.23,.21,.19],dense:{views:{front:[],back:[],left:[],right:[]},
 paired:Array.from({length:12},(_,i)=>({at:.32+i*.015,width:.23-i*.003,depth:.19-i*.002})),contourPoints:832,pairedWidths:12,pairedDepths:12}}
const profile=()=>makeTorsoFitProfile(ref,'turi')!
const data=new Map<string,string>()
beforeEach(()=>{
 data.clear();data.set('accountId','torso-test');data.set('accountOwnerKey','google:fictional-fixture')
 vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null})
})
afterEach(async()=>{const scope=avatarScope();if(scope)await removeAvatarHead(scope);vi.unstubAllGlobals()})
const blob=new Blob([new Uint8Array(20)])
it('round trips only numeric torso data bound to the verified body',()=>{
 const fit=profile()
 expect(fit?.stations).toHaveLength(12)
 expect(Object.keys(fit).sort()).toEqual(['assetSha256','body','contourPoints','spans','stations','version'].sort())
 const round=restoreTorsoFitReference(JSON.parse(JSON.stringify(fit)),'turi')!
 expect(round).toEqual(ref)
 expect(makeTorsoFitProfile(round,'turi')).toEqual(fit)
 expect(restoreTorsoFitReference(fit,'classic')).toBeNull()
 expect(restoreTorsoFitReference(fit,'unlisted')).toBeNull()
})
it('rejects unknown fields, wrong body or version, malformed and oversized numeric stations',()=>{
 const p=profile()
 for(const bad of [{...p,version:2},{...p,assetSha256:'wrong'},{...p,body:'classic'},{...p,photo:new Blob(['photo'])},
 {...p,spans:[.2,NaN,.2]},{...p,spans:new Array(3)},{...p,stations:[[.31,.2,.5]]},
 {...p,stations:[[.31,null,null]]},{...p,stations:[[.33,.2,.2],[.32,.2,.2]]},{...p,stations:new Array(129).fill([.31,.2,.2])},
 {...p,contourPoints:1e9}])expect(validateTorsoFitProfile(bad,'turi')).toBeNull()
})
it('uses an ephemeral account-local Career mapping, not exported userData',()=>{
 const h=new Group(),other=new Group()
 rememberCareerTorsoFit(h,profile(),'turi')
 expect(careerTorsoReference(h,'turi')).toEqual(ref)
 expect(careerTorsoReference(h,'classic')).toBeNull()
 expect(careerTorsoReference(other,'turi')).toBeNull()
 expect(h.userData).toEqual({})
 expect(careerTorsoReference(h.clone(),'turi')).toBeNull()
 rememberCareerTorsoFit(h,null,'turi');expect(careerTorsoReference(h,'turi')).toBeNull()
})
it('keeps legacy records valid; saves only whitelisted fields and reopens numeric fit',async()=>{
 const scope=avatarScope()!
 await saveAvatarHead(scope,{blob,enabled:true,outfit:'original'})
 expect((await readAvatar(scope))?.torsoFit).toBeUndefined()
 const record={blob,enabled:true,outfit:'original',body:'turi',torsoFit:profile(),rawPhoto:new Blob(['forbidden'])}
 await saveAvatarHead(scope,record)
 const reopened=await readAvatar(scope)
 expect(reopened?.torsoFit).toEqual(profile())
 expect(reopened).not.toHaveProperty('rawPhoto')
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('tpg-private-avatar-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
 const stored=await new Promise<any>((resolve,reject)=>{const req=db.transaction('heads','readonly').objectStore('heads').get(scope);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
 expect(stored).not.toHaveProperty('rawPhoto')
 await new Promise<void>((resolve,reject)=>{const tx=db.transaction('heads','readwrite');tx.objectStore('heads').put({...stored,torsoFit:{...profile(),assetSha256:'corrupted'}},scope);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)})
 db.close()
 const corrupted=await readAvatar(scope);expect(corrupted?.blob.size).toBe(20);expect(corrupted?.torsoFit).toBeUndefined()
})
it('guards the combined 8 MiB budget and rejects cross-body fit writes without overwriting',async()=>{
 const scope=avatarScope()!;await saveAvatarHead(scope,{blob,outfit:'original',enabled:true})
 await expect(saveAvatarHead(scope,{blob,outfit:'original',body:'classic',enabled:true,torsoFit:profile()})).rejects.toThrow(/match/)
 await expect(saveAvatarHead(scope,{blob:new Blob([new Uint8Array(8*1024*1024)]),outfit:'original',body:'turi',enabled:true,torsoFit:profile()})).rejects.toThrow(/8 MiB/)
 expect((await readAvatar(scope))?.blob.size).toBe(20)
})
