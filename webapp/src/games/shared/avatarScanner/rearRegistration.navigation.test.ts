// @vitest-environment node
import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {fitRear} from './blendViews'

// Work below the 448 px mask limit to test the transform independently
// of the browser's resizing kernel. No portraits or detector are required.
class Canvas {
 constructor(public width=384,public height=384,public data=new Uint8ClampedArray(width*height*4)){}
 getContext(){return this}
 drawImage(source:Canvas){this.data=source.data}
 getImageData(){return {data:this.data}}
}
beforeEach(()=>vi.stubGlobal('document',{createElement:()=>new Canvas()}))
afterEach(()=>vi.unstubAllGlobals())

function back(cx:number,top:number,w=384,h=384,cutout=false){
 const frame=new Canvas(w,h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const hair=((x-cx)/104)**2+((y-top-128)/128)**2<=1
  const neck=Math.abs(x-cx)<60&&y>top+218
  const color=neck?[173,121,94,255]:hair?[0,4,9,255]:[0,255,0,cutout?0:255]
  frame.data.set(color,4*(y*w+x))
 }
 return frame as unknown as HTMLCanvasElement
}

test('black hair survives a transparent border and the wall never enters the field',()=>{
 const cutout=fitRear(back(192,19,384,384,true))
 const solid=fitRear(back(192,19))
 expect(cutout.registration).toEqual(solid.registration)
 expect(cutout.field.every((c,i)=>c===solid.field[i])).toBe(true)
 const center=4*(48*cutout.size+48)
 expect(Array.from(cutout.field.slice(center,center+4))).toEqual([0,4,9,255])
 expect(cutout.field.some((c,i)=>i%4===1&&c===255)).toBe(false)
})

test('side lighting does not change the registered head or add wall pixels to the nape',()=>{
 const original=fitRear(back(195,25))
 for(const direction of [-1,1]){
  const frame=back(195,25) as unknown as Canvas
  for(let y=0;y<frame.height;y++)for(let x=0;x<frame.width;x++){
   const i=(frame.width*y+x)*4
   if(frame.data[i+1]!==255)continue
   const level=177+direction*119*(x/frame.width-.5)+16*y/frame.height
   frame.data.set([level,level-5,level-2],i)
  }
  const lit=fitRear(frame as unknown as HTMLCanvasElement)
  expect(lit.registration).toEqual(original.registration)
  expect(lit.field.every((v,i)=>v===original.field[i])).toBe(true)
 }
})

test('an abrupt two-colour backdrop is not a light gradient',()=>{
 const frame=back(195,25) as unknown as Canvas
 for(let i=0;i<frame.width*frame.height;i++){
  if(frame.data[i*4+1]===255&&i%frame.width>=frame.width/2)
   frame.data.set([238,185,202,255],4*i)
 }
 expect(()=>fitRear(frame as unknown as HTMLCanvasElement)).toThrow(/back of your head/)
})

test('rear registration follows a shifted crown and preserves scale across different crops',()=>{
 const original=fitRear(back(192,19)).registration!
 const shifted=fitRear(back(228,46,364,432)).registration!
 expect(shifted.cx*364).toBeCloseTo(228)
 expect(Math.abs(shifted.top*432-46)).toBeLessThan(3)
 expect(Math.abs(shifted.width*364-original.width*384)).toBeLessThan(4)
 expect(Math.abs(shifted.height*432-original.height*384)).toBeLessThan(4)
 expect(shifted.aspect).toBeCloseTo(shifted.width*364/(shifted.height*432),6)
})

test('recentering does not accept a clipped top, off-center crop, or empty alpha mask',()=>{
 expect(()=>fitRear(back(232,-8))).toThrow(/back of your head/)
 expect(()=>fitRear(back(116,24))).toThrow(/back of your head/)
 expect(()=>fitRear(new Canvas() as unknown as HTMLCanvasElement)).toThrow(/back of your head/)
})
