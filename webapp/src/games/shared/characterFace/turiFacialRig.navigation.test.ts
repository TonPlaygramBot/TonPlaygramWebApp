// @vitest-environment node
import {readFileSync} from 'node:fs'
import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,Uint32BufferAttribute,Group,MeshStandardMaterial,SkinnedMesh,Mesh} from 'three'
import {expect,it,vi} from 'vitest'
import {decodeTuriFaceSidecar,findCanonicalTuriHead,installTuriFaceFromBuffer,installTuriFacialRig,TURI_FACE_TARGETS,TURI_FACE_SIDECAR} from './turiFacialRig'
const V=130154,I=288306
const fp=[
 [0,-.000676691241,1.704595208168,-.114845372736],[199,-.002143847523,1.736017942429,-.085992470384],
 [4201,.007931129076,1.660702466965,-.131141126156],[16001,.022416513413,1.736073613167,-.060317710042],
 [40001,.059341479093,1.527912497520,.064859405160],[70001,-.015201375820,1.698674798012,-.109052792192],
 [100001,-.048147037625,1.506724476814,.048590760678],[130153,-.056617647409,1.612647056580,.052726127207]
] as const
function fixture(){
 const g=new BufferGeometry(),p=new Float32BufferAttribute(new Float32Array(V*3),3)
 for(const [i,x,y,z]of fp)p.setXYZ(i,x,y,z)
 g.setAttribute('position',p);g.setAttribute('skinIndex',new Uint16BufferAttribute(new Uint16Array(V*4),4));g.setAttribute('skinWeight',new Float32BufferAttribute(new Float32Array(V*4),4));g.setIndex(new Uint32BufferAttribute(new Uint32Array(I),1))
 const material=new MeshStandardMaterial();material.name='Turi multi-view head'
 const head=new SkinnedMesh(g,material),body=new Mesh(new BufferGeometry()),root=new Group();root.add(head,body)
 return {root,head,body,g}
}
const bytes=()=>Uint8Array.from(readFileSync(new URL('../../../../public/assets/character-voice/turi-face-rig.bin',import.meta.url))).buffer
it('loads the exact ten sparse verified targets, not open-mouth visemes',()=>{
 const b=bytes(),shapes=decodeTuriFaceSidecar(b)
 expect(b.byteLength).toBe(185806);expect(shapes.map(s=>s.name)).toEqual([...TURI_FACE_TARGETS])
 expect(shapes.every(s=>s.count===V&&s.array.some(v=>v!==0)&&s.array.every(Number.isFinite))).toBe(true)
 expect(shapes.some(({name})=>name.startsWith('viseme_')||name==='jawOpen')).toBe(false)
})
it('rejects malformed sparse sidecars, wrong mesh fingerprint and noncanonical materials',()=>{
 const b=bytes(),v=new DataView(b);v.setUint32(0,0,true);expect(()=>decodeTuriFaceSidecar(b)).toThrow()
 const b2=bytes(),w=new DataView(b2);w.setUint32(24,V,true);expect(()=>decodeTuriFaceSidecar(b2)).toThrow()
 const {root,head,g}=fixture();g.getAttribute('position').setX(40001,.09);expect(findCanonicalTuriHead(root)).toBeUndefined();expect(installTuriFaceFromBuffer(root,bytes())).toBeNull();expect(head.geometry).toBe(g)
 const f=fixture();(f.head.material as MeshStandardMaterial).name='Another head';expect(installTuriFaceFromBuffer(f.root,bytes())).toBeNull()
})
it('keeps canonical source, body and skin attributes untouched and reuses the rig geometry',()=>{
 const {root,head,body,g}=fixture(),bodyGeometry=body.geometry,material=head.material
 const result=installTuriFaceFromBuffer(root,bytes())!
 expect(result.closedMouthOnly).toBe(true);expect(result.cpuMorphBytes).toBe(15618480)
 expect(head.geometry).not.toBe(g);expect(g.morphAttributes.position).toBeUndefined();expect(head.geometry.index).toBe(g.index)
 expect(head.geometry.getAttribute('position')).toBe(g.getAttribute('position'));expect(head.geometry.getAttribute('skinWeight')).toBe(g.getAttribute('skinWeight'))
 expect(head.material).toBe(material);expect(body.geometry).toBe(bodyGeometry)
 expect(head.morphTargetInfluences).toEqual(Array(10).fill(0))
 const again=new SkinnedMesh(g,material),other=new Group();other.add(again)
 expect(installTuriFaceFromBuffer(other,bytes())?.targets).toEqual(result.targets);expect(again.geometry).toBe(head.geometry)
})
it('avoids loading for a noncanonical actor and preserves neutral when aborted',async()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher)
 try{
  expect(await installTuriFacialRig(new Group())).toBeNull();expect(fetcher).not.toHaveBeenCalled()
  const {root,head,g}=fixture(),abort=new AbortController();abort.abort()
  await expect(installTuriFacialRig(root,abort.signal)).rejects.toThrow()
  expect(head.geometry).toBe(g);expect(fetcher).not.toHaveBeenCalled()
 }finally{vi.unstubAllGlobals()}
})
it('uses only the versioned local sidecar path and rejects changed asset bytes before mutation',async()=>{
 const {root,head,g}=fixture(),b=bytes();new DataView(b).setUint8(0,0)
 const fetcher=vi.fn(async(_url:string)=>new Response(b,{status:200}))
 vi.stubGlobal('fetch',fetcher)
 try{
  await expect(installTuriFacialRig(root)).rejects.toThrow();expect(fetcher.mock.calls[0][0]).toBe(TURI_FACE_SIDECAR);expect(head.geometry).toBe(g)
 }finally{vi.unstubAllGlobals()}
})
it('does not fetch for a noncanonical preview or a Career that has already exited',async()=>{
 const {tryInstallTuriFacialRig,stageTuriFacialRig}=await import('./optionalTuriRig')
 const fetcher=vi.fn()
 vi.stubGlobal('fetch',fetcher)
 try{
  expect(await tryInstallTuriFacialRig(new Group())).toBeNull()
  const owner=new AbortController();owner.abort()
  expect(await stageTuriFacialRig(owner.signal).install(fixture().root)).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
 }finally{vi.unstubAllGlobals()}
})
it('spends the 2.5s waiting budget only after the body is ready and ignores a late response',async()=>{
 const {stageTuriFacialRig}=await import('./optionalTuriRig')
 const owner=new AbortController(),off=vi.spyOn(owner.signal,'removeEventListener')
 let finish!:(response:Response)=>void
 const fetcher=vi.fn((_url:string,_options:RequestInit)=>new Promise<Response>(resolve=>{finish=resolve}))
 vi.useFakeTimers();vi.stubGlobal('fetch',fetcher)
 try{
  const {root,head,g}=fixture(),stage=stageTuriFacialRig(owner.signal)
  expect(fetcher).toHaveBeenCalledTimes(1)
  const signal=fetcher.mock.calls[0][1].signal!
  vi.advanceTimersByTime(8000)
  const result=stage.install(root)
  vi.advanceTimersByTime(2499)
  expect(signal.aborted).toBe(false)
  vi.advanceTimersByTime(1)
  expect(await result).toBeNull();expect(signal.aborted).toBe(true)
  expect(vi.getTimerCount()).toBe(0);expect(off).toHaveBeenCalledWith('abort',stage.cancel)
  finish(new Response(bytes()))
  await vi.runAllTimersAsync()
  expect(head.geometry).toBe(g)
 }finally{vi.useRealTimers();vi.unstubAllGlobals();off.mockRestore()}
})
it('releases an abandoned body and handles sidecar failures before install without a retry',async()=>{
 const {stageTuriFacialRig}=await import('./optionalTuriRig')
 const {root,head,g}=fixture()
 const fetcher=vi.fn((_url:string,_options:RequestInit)=>Promise.reject(new Error('offline')))
 vi.stubGlobal('fetch',fetcher)
 try{
  const owner=new AbortController(),first=stageTuriFacialRig(owner.signal)
  owner.abort()
  expect(fetcher.mock.calls[0][1].signal?.aborted).toBe(true)
  expect(await first.install(root)).toBeNull()
  const second=stageTuriFacialRig()
  await new Promise(resolve=>setImmediate(resolve))
  expect(await second.install(root)).toBeNull()
  expect(head.geometry).toBe(g);expect(fetcher).toHaveBeenCalledTimes(2)
 }finally{vi.unstubAllGlobals()}
})
it('stages verified bytes once, installs only on canonical Turi and reuses a successful result',async()=>{
 // Isolate the shared cache from tests of cold or damaged sidecars.
 vi.resetModules()
 const {stageTuriFacialRig}=await import('./optionalTuriRig')
 const {installTuriFacialRig}=await import('./turiFacialRig')
 const {root,head,g}=fixture(),b=bytes()
 const fetcher=vi.fn(async()=>new Response(b))
 vi.stubGlobal('fetch',fetcher)
 try{
  const stage=stageTuriFacialRig()
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(head.geometry).toBe(g)
  const report=await stage.install(root)
  expect(report?.targets).toEqual([...TURI_FACE_TARGETS])
  expect(head.geometry).not.toBe(g)
  expect((await installTuriFacialRig(fixture().root))?.targets).toEqual(report?.targets)
  expect(fetcher).toHaveBeenCalledTimes(1)
 }finally{vi.unstubAllGlobals();vi.resetModules()}
})
