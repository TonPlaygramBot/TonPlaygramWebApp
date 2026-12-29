// @vitest-environment node
import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import 'fake-indexeddb/auto'
import {avatarScope,readAvatar,removeAvatarHead,saveAvatarHead} from './storage'
import {validateHeadGLB} from './headModel'

const data=new Map<string,string>()
beforeEach(()=>{
 data.clear()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)})
 data.set('accountId','a');data.set('accountOwnerKey','google:own-user')
})
afterEach(()=>vi.unstubAllGlobals())
function glb(doc:object){
 const text=new TextEncoder().encode(JSON.stringify(doc))
 const padded=(text.length+3)&~3
 const out=new ArrayBuffer(20+padded+8);const v=new DataView(out)
 v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,out.byteLength,true);v.setUint32(12,padded,true);v.setUint32(16,0x4e4f534a,true)
 const arr=new Uint8Array(out);arr.fill(32,20,20+padded);arr.set(text,20)
 v.setUint32(20+padded,0,true);v.setUint32(24+padded,0x004e4942,true)
 return out
}
test('only a signed-in owner scope can read, replace and delete the local avatar',async()=>{
 const scope=avatarScope('a')!;expect(scope).toBeTruthy()
 const blob=new Blob([new Uint8Array(20)])
 await saveAvatarHead(scope,{blob,outfit:'navy',enabled:true})
 expect((await readAvatar(scope))?.outfit).toBe('navy')
 data.set('accountOwnerKey','google:other-user')
 expect(await readAvatar(scope)).toBeNull()
 await expect(saveAvatarHead(scope,{blob,outfit:'olive',enabled:true})).rejects.toThrow()
 await expect(removeAvatarHead(scope)).rejects.toThrow()
 data.set('accountOwnerKey','google:own-user')
 expect((await readAvatar(scope))?.enabled).toBe(true)
 await removeAvatarHead(scope);expect(await readAvatar(scope)).toBeNull()
})
test('guest and mismatched account scopes fail closed',()=>{
 expect(avatarScope('wrong')).toBeNull()
 for(const owner of ['guest','google:', 'google:space invalid','']){data.set('accountOwnerKey',owner);expect(avatarScope()).toBeNull()}
})
test('GLB accepts embedded data only and rejects external files or extra rigs',()=>{
 const base={asset:{version:'2.0'},buffers:[{byteLength:0}],images:[{bufferView:0}],nodes:[],meshes:[]}
 expect(()=>validateHeadGLB(glb(base))).not.toThrow()
 expect(()=>validateHeadGLB(glb({...base,images:[{uri:'https://example.com/photo.png'}]}))).toThrow()
 expect(()=>validateHeadGLB(glb({...base,buffers:[{uri:'https://example.com/mesh.bin'}]}))).toThrow()
 expect(()=>validateHeadGLB(glb({...base,skins:[{}]}))).toThrow()
 expect(()=>validateHeadGLB(glb({...base,accessors:[{count:500000}]}))).toThrow()
})
