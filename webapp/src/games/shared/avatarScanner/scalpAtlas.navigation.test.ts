// @vitest-environment node
import {test,expect} from 'vitest'
import {taperScalpAtlas} from './scalpAtlas'

test('the rear pole has one UV, with finite angular density and aligned photo landmarks',()=>{
 const C=144,R=50,w=1024,h=512
 const uv:number[]=[],data=new Uint8ClampedArray(w*h*4)
 for(let j=0;j<=R;j++)for(let i=0;i<=C;i++)uv.push(i/C,1-j/R)
 const src=(x:number)=>Math.round(120+80*Math.cos((x+.5)*2*Math.PI/w))
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=4*(j*w+i)
  data[k]=src(i)
  data[k+1]=j%256
  data[k+3]=255
 }
 const original=uv.slice(),pixels=data.slice()
 taperScalpAtlas(uv,C,R,data,w,h)
 expect(uv.slice(0,39*(C+1)*2)).toEqual(original.slice(0,39*(C+1)*2))
 expect(Buffer.compare(Buffer.from(data.buffer,0,388*w*4),Buffer.from(pixels.buffer,0,388*w*4))).toBe(0)
 for(let i=0;i<=C;i++)expect(uv[2*(R*(C+1)+i)]).toBe(.5)
 for(let j=39;j<R;j++){
  const k=2*(j*(C+1))
  const span=uv[k+2*C]-uv[k]
  // On each successive physical ring the number of allocated pixels
  // contracts with its radius, instead of retaining a full 1024 px.
  expect(span/(R-j)).toBeCloseTo(1/12,8)
  for(let i=1;i<C;i++)expect(uv[k+2*i]).toBeGreaterThan(uv[k+2*i-2])
 }
 for(const j of [401,453,477,495,507]){
  const progress=(j+.5)*R/h-38,lo=Math.floor(progress)
  for(const c of [12,29,68,97,124]){
   const k=2*((lo+38)*(C+1)+c)
   const x=(uv[k]+(uv[k+2*(C+1)]-uv[k])*(progress-lo))*w-.5
   const offset=4*(j*w+Math.floor(x))
   const r=data[offset]+(data[offset+4]-data[offset])*(x-Math.floor(x))
   expect(Math.abs(r-src(w*c/C-.5))).toBeLessThan(2)
   expect(data[offset+1]).toBe(j%256)
   expect(data[offset+3]).toBe(255)
  }
 }
 for(let i=0;i<w;i++)if(data[4*((h-1)*w+i)]!==data[4*((h-1)*w)])throw Error('Multiple pole colours')
})
