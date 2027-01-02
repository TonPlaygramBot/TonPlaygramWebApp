// @vitest-environment node
import {CanvasTexture,Group,Mesh,MeshStandardMaterial,PlaneGeometry,Texture} from 'three'
import {expect,it,vi} from 'vitest'
import {budgetedHeadBytes,canKeepObservedPortrait,markObservedPortrait} from './portraitTextureBudget'
const image=(width:number,height:number)=>({width,height}) as HTMLCanvasElement
const observed=(pixels:number)=>{const t=new CanvasTexture(image(2048,2048));markObservedPortrait(t,pixels);return t}
const group=(map:Texture,other?:Texture)=>{const g=new Group(),f=new Mesh(new PlaneGeometry(),new MeshStandardMaterial({map}));f.name='Portrait';g.add(f);if(other){const s=new Mesh(new PlaneGeometry(),new MeshStandardMaterial({map:other}));s.name='Scalp';g.add(s)}return g}
it('allows exactly the marked local high-resolution face atlas and bounded other maps',()=>{
 expect(canKeepObservedPortrait(group(observed(1400),new CanvasTexture(image(1024,512))))).toBe(true)
 expect(canKeepObservedPortrait(group(observed(1024)))).toBe(false)
 expect(canKeepObservedPortrait(group(observed(1400),new CanvasTexture(image(2048,2048))))).toBe(false)
 const arbitrary=new CanvasTexture(image(2048,2048));arbitrary.name='Portrait';arbitrary.userData.observedPixels=2000
 expect(canKeepObservedPortrait(group(arbitrary))).toBe(false)
})
it('does not upscale low resolution or try extra encoding for unmarked data',async()=>{
 const encode=vi.fn(async()=>new ArrayBuffer(100)),validate=vi.fn()
 await budgetedHeadBytes(false,encode,validate)
 expect(encode).toHaveBeenCalledExactlyOnceWith(1024)
})
it('falls back to exactly 1024 on oversize or invalid high resolution, preserves 8MiB cap',async()=>{
 const encode=vi.fn(async(limit:number)=>new ArrayBuffer(limit===2048?8*1024*1024+1:100)),validate=vi.fn()
 expect((await budgetedHeadBytes(true,encode,validate)).byteLength).toBe(100)
 expect(encode.mock.calls).toEqual([[2048],[1024]])
 const invalid=vi.fn((b:ArrayBuffer)=>{if(b.byteLength===200)throw Error('invalid')})
 const retry=vi.fn(async(limit:number)=>new ArrayBuffer(limit===2048?200:100))
 expect((await budgetedHeadBytes(true,retry,invalid)).byteLength).toBe(100)
 await expect(budgetedHeadBytes(true,async()=>new ArrayBuffer(8*1024*1024+1),validate)).rejects.toThrow(/budget/)
})
