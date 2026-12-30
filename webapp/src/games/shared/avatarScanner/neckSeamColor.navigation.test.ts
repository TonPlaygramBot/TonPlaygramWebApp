// @vitest-environment node
import {afterEach,expect,test,vi} from 'vitest'
import {BufferGeometry,Color,DataTexture,Float32BufferAttribute,Mesh,MeshStandardMaterial,RepeatWrapping,SRGBColorSpace,Texture} from 'three'
import {matchNeckTint} from './neckSeamColor'

afterEach(()=>vi.unstubAllGlobals())
const seam=9
const linear=(v:number)=>new Color(v/255,0,0).convertSRGBToLinear().r
function setup(texture:Texture,stride:number){
 texture.colorSpace=SRGBColorSpace
 const scalp=new Mesh(new BufferGeometry(),new MeshStandardMaterial({map:texture}))
 const uv=new Float32BufferAttribute(new Float32Array(2*(seam+48)),2)
 for(let i=0;i<48;i++)uv.setXY(seam+i,.5,.6875)
 scalp.geometry.setAttribute('uv',uv)
 const neck=new BufferGeometry(),positions:number[]=[],colors:number[]=[],coords:number[]=[]
 for(const y of [-.024,-.008,0])for(let i=0;i<stride;i++){
  positions.push(0,y,0)
  colors.push(.6,.6,.6)
  coords.push(i%2?.25:0,.5)
 }
 neck.setAttribute('position',new Float32BufferAttribute(positions,3))
 neck.setAttribute('color',new Float32BufferAttribute(colors,3))
 neck.setAttribute('uv',new Float32BufferAttribute(coords,2))
 return {scalp,neck,uv,color:neck.getAttribute('color')}
}

test('the upper row matches the baked scalp in linear light across the repeating neck UV',()=>{
 const scalpMap=new DataTexture(new Uint8Array([126,174,90,255,177,122,85,255]),2,1)
 const atlas=new DataTexture(new Uint8Array([118,132,79,255,184,130,95,255]),2,1)
 atlas.wrapS=RepeatWrapping;atlas.colorSpace=SRGBColorSpace
 const {scalp,neck,uv,color}=setup(scalpMap,49)
 for(let i=0;i<48;i++)uv.setXY(seam+i,i%2?.75:.25,.5)
 matchNeckTint(scalp,seam,neck,atlas,49)
 for(let i=0;i<49;i++){
  const base=i%2?linear(118):(linear(118)+linear(184))/2
  const target=linear(i%2?177:126)
  expect(color.getX(98+i)*base).toBeCloseTo(target,5)
  expect(color.getX(49+i)).toBeCloseTo((.6+target/base)*.5,5)
  expect(color.getX(i)).toBeCloseTo(.6,5)
 }
 expect(color.getY(98)).toBe(color.getY(146))
 expect(color.getZ(98)).toBe(color.getZ(146))
 // A bad dark texel must not cause runaway gain in the adjacent triangles.
 const dark=new DataTexture(new Uint8Array([0,0,0,255]),1,1)
 matchNeckTint(scalp,seam,neck,dark,49)
 expect(color.getX(98)).toBe(4)
})

test('the upright preview and flipped GLB read matching small crops even without a neck atlas',()=>{
 const getImageData=vi.fn(()=>({data:new Uint8ClampedArray([16,30,75,255,224,30,75,255])}))
 const image={width:8,height:8,getContext:()=>({getImageData})}
 const preview=setup(new Texture(image),48)
 matchNeckTint(preview.scalp,seam,preview.neck,null,48)
 expect(getImageData).toHaveBeenCalledWith(3,2,2,1)
 expect(preview.color.getX(96)).toBeCloseTo((linear(16)+linear(224))/2,5)
 const drawImage=vi.fn()
 const scratch={width:0,height:0,getContext:()=>({drawImage,getImageData})}
 vi.stubGlobal('document',{createElement:()=>scratch})
 const bitmap={width:8,height:8}
 const savedMap=new Texture(bitmap)
 savedMap.flipY=false
 const saved=setup(savedMap,48)
 matchNeckTint(saved.scalp,seam,saved.neck,null,48)
 expect(drawImage).toHaveBeenCalledWith(bitmap,3,5,2,1,0,0,2,1)
 expect(saved.color.array).toEqual(preview.color.array)
 expect([scratch.width,scratch.height]).toEqual([1,1])
})

test('missing textures, refused readback or damaged seam data leave the authored shading intact',()=>{
 const image={width:8,height:8,getContext:()=>{throw Error('blocked')}}
 const {scalp,neck,color,uv}=setup(new Texture(image),48)
 const before=color.array.slice()
 matchNeckTint(scalp,seam,neck,null,48)
 scalp.material.map=null
 matchNeckTint(scalp,seam,neck,null,48)
 scalp.material.map=new DataTexture(new Uint8Array([255,0,0,255]),1,1)
 uv.setXY(seam+20,NaN,0)
 matchNeckTint(scalp,seam,neck,null,48)
 expect(color.array).toEqual(before)
})
