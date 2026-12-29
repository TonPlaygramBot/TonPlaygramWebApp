// @vitest-environment node
import {expect,test} from 'vitest'
import {Vector3} from 'three'
import {fitNape,fitShell,type RegisteredView} from './headVolume'
import {scalpGrid,type Surface} from './portrait'
import {neckPoint} from './neckWrap'
import topology from './topology'

// Intersect a horizontal slice with the chin -> occiput meridian in the
// same millimetres used by the collar. No image detector or GPU is needed.
test.each([.9,1,1.1])('human nape meets the neck without a shelf at head scale %s',scale=>{
 const points=topology.base.map(([x,y,z])=>new Vector3(10*x,10*(y-2.66),10*(z+2.43)).multiplyScalar(scale))
 for(const style of ['photo','short','bare'] as const){
  const {C,R,pos}=scalpGrid({points} as Surface,style)
  const rear=(y:number)=>{
   for(let j=0;j<R;j++){
    const a=3*(j*(C+1)+C/2),b=a+3*(C+1)
    if(pos[a+1]<=y&&pos[b+1]>y){
     const t=(y-pos[a+1])/(pos[b+1]-pos[a+1])
     return -(pos[a+2]*(1-t)+pos[b+2]*t)
    }
   }
   throw Error('Missing cross section')
  }
  const neck=-neckPoint(new Vector3(),0,-1,-65,1,1,0).z
  expect(Math.abs(rear(-65)-neck)).toBeLessThan(4)
  expect(rear(-80)).toBeLessThan(neck)
  expect(rear(-45)).toBeGreaterThan(neck)
  expect(rear(-45)).toBeLessThan(neck+15)
  for(let y=-75;y<0;y+=5){
   expect(rear(y+5)).toBeGreaterThanOrEqual(rear(y)-.25)
  }
  for(let j=0;j<=R;j++){
   const a=3*j*(C+1),b=a+3*C
   expect(pos.slice(a,a+3)).toEqual(pos.slice(b,b+3))
  }
 }
})

// A known section of a head, including a duplicate UV column and two fixed
// ends. A wider measured silhouette should change depth but never breadth.
function scaffold(){
 const C=72,R=52,pos:number[]=[]
 for(let j=0;j<=R;j++)for(let k=0;k<=C;k++){
  const theta=2*Math.PI*(k%C)/C
  pos.push(70*Math.sin(theta),44-j*2.5,-39-70*Math.cos(theta))
 }
 return {C,R,pos}
}

test('a grazing view expands the observed outline without pulling out a hidden ridge behind the ear',()=>{
 const grid=scaffold()
 // The front outline already matches this cylinder. One oblique image
 // indicates 16 mm more hair in the direction of its visible edge.
 const planes=Array.from({length:11},(_,i)=>{
  const a=.1*(i-5)
  return {axis:new Vector3(Math.sin(a),0,Math.cos(a)),limit:70-39*Math.cos(a)}
 })
 const axis=new Vector3(.6,0,-.8)
 const fit=fitShell(grid,[...planes,{axis,limit:70+39*.8+16}])!
 const displacement=(column:number)=>{
  const k=3*(6*(grid.C+1)+column)
  return new Vector3().fromArray(fit.pos,k).distanceTo(new Vector3().fromArray(grid.pos,k))
 }
 expect(displacement(7)).toBeGreaterThan(12) // on the observed outline
 expect(displacement(17)).toBeLessThan(2)   // 23 mm inside it
 expect(displacement(18)).toBeLessThan(1)   // 28 mm inside it
 expect(displacement(0)).toBe(displacement(grid.C))
})
function side(yaw:number,depth:number,scale=1):RegisteredView{
 const s=Math.sin(yaw*Math.PI/180),c=Math.cos(yaw*Math.PI/180)
 const cx=265+39*s*scale
 return {x:265,y:175,sx:scale,sy:1.3,u:new Vector3(c,0,-s),v:new Vector3(0,1,0),
  w:new Vector3(s,0,c),face:[new Float32Array(400),new Float32Array(400)],
  frame:{w:540,h:400,inside:()=>true,sample:()=>undefined,
   span:()=>({l:cx-depth*scale,r:cx+depth*scale,width:2*depth*scale})}}
}

test('bilateral contours fit the nape under the ears, locking both elevations and face join',()=>{
 const grid=scaffold(),{pos,C,R}=grid
 const next=fitNape(grid,[side(60,76,1.6),side(-55,76,.94)])
 expect(next).not.toBe(pos)
 const offset=3*(C+1)*30
 expect(pos[offset+2]-next[offset+2]).toBeGreaterThan(4)
 for(let i=0;i<pos.length;i+=3){
  if(pos[i]!==next[i]||pos[i+1]!==next[i+1])throw Error('Changed head width or height')
  if(Math.abs(next[i+2]-pos[i+2])>8)throw Error('Exceeded depth bound')
 }
 for(let j=0;j<=R;j++){
  const i=3*(C+1)*j
  expect(next.slice(i,i+3)).toEqual(next.slice(i+3*C,i+3*C+3))
 }
 expect(next.slice(0,3*(C+1))).toEqual(pos.slice(0,3*(C+1)))
 expect(next.slice(-3*(C+1))).toEqual(pos.slice(-3*(C+1)))
})

test('a clipped photo, same side twice or incompatible observations keep the original skull',()=>{
 const grid=scaffold(),a=side(58,76),clipped=side(-61,76)
 clipped.frame.span=()=>undefined
 for(const views of [[a],[a,a],[a,clipped],[a,side(-52,67)],[a,side(-42,114)]]){
  expect(fitNape(grid,views)).toBe(grid.pos)
 }
})
