// @vitest-environment node
import {expect,test} from 'vitest'
import {Vector3} from 'three'
import {fitNape,type RegisteredView} from './headVolume'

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
