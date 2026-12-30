// @vitest-environment node
import {expect,test} from 'vitest'
import {Euler,MathUtils,Vector3} from 'three'
import {classify,fitCamera,measure,refineDepth} from './multiView'
import topology from './topology'

const face=()=>topology.base.map(([x,y,z])=>new Vector3(10*x,10*(y-2.66),10*(z+2.43)))

// Known weak-perspective poses with different crops, scales and simultaneous
// rotations. Project actual landmark positions independently of fitCamera.
function photo(index:number,yaw:number,pitch:number,roll:number,shape=face()){
 const {degToRad}=MathUtils
 const rotation=new Euler(degToRad(pitch),degToRad(yaw),degToRad(roll),'ZXY')
 const image={width:880,height:760} as HTMLCanvasElement
 const scale=index===2?2.3:1.9
 const points=shape.map(p=>{
  const v=p.clone().applyEuler(rotation)
  return {x:.48+v.x*scale/image.width,y:.44-v.y*scale/image.height,z:-v.z*scale/image.width}
 })
 return {index,image,points}
}

test('a pitched profile is judged by its camera roll, independently of its turn',()=>{
 const {left,front,right}=classify([photo(2,45,12,15),photo(1,-42,17,-12),photo(0,7,12,8)])
 for(const [i,view] of [front,left,right].entries()){
  expect(view.camera.yaw).toBeCloseTo([7,-42,45][i],7)
  expect(view.camera.pitch).toBeCloseTo([12,17,12][i],7)
  expect(view.camera.roll).toBeCloseTo([8,-12,15][i],7)
 }
 // Pitch can also hide a real tilt if roll is inferred from the eye line.
 expect(()=>measure(photo(1,-45,18,30))).toThrow(/upright/)
 expect(()=>measure(photo(2,46,16,-29))).toThrow(/upright/)
})

test('a misplaced group of anchors does not turn the fitted face or erase nearby relief',()=>{
 const initial=face(),truth=face(),result=face()
 for(const p of truth)p.z+=7*Math.exp(-p.distanceToSquared(initial[323])/400)
 const views=[photo(1,-32,8,-13,truth),photo(2,44,-8,11,truth)]
 const measured=views.map(view=>{
  const sign=view.index===1?1:-1
  for(const i of [1,5,195,4,197]){
   view.points[i].x+=sign*32/view.image.width
   view.points[i].y+=sign*22/view.image.height
  }
  return measure(view)
 })
 refineDepth(result,measured)
 const rms=Math.sqrt(result.reduce((sum,p,i)=>sum+(p.z-truth[i].z)**2,0)/result.length)
 expect(rms).toBeLessThan(.2)
 expect(result[323].z-initial[323].z).toBeGreaterThan(4)
 expect(result.every((p,i)=>p.x===initial[i].x&&p.y===initial[i].y)).toBe(true)
})

test('local outlier suppression does not excuse a broadly inconsistent capture',()=>{
 const view=photo(0,0,0,0)
 view.points.forEach((p,i)=>{
  p.x+=.06*Math.sin(i*1.17)
  p.y+=.06*Math.cos(i*2.34)
 })
 expect(()=>measure(view)).toThrow(/unclear/)
})

test('camera calibration stays stable across 50 combinations of turns and one-sided tracking errors',()=>{
 const shape=face()
 const poses=[[-32,8,-13],[44,-8,11],[40,-14,8],[-44,15,-14],[7,12,8]]
 const cheek=[33,133,70,234,127,116,50,205]
 const regions=[[33],[10,127,234,356],[1,5,195,4,197],cheek,[...cheek,10,172,9,61,98,152,6]]
 let count=0,squared=0,worst=0
 for(const [yaw,pitch,roll] of poses){
  const {points,image}=photo(0,yaw,pitch,roll,shape)
  for(const ids of regions)for(const sign of [-1,1]){
   const pixels=points.map(p=>new Vector3(p.x*image.width,-p.y*image.height,0))
   for(const id of ids){
    pixels[id].x+=sign*32
    pixels[id].y-=sign*22
   }
   const pose=fitCamera(shape,pixels)
   const error=Math.hypot(pose.yaw-yaw,pose.pitch-pitch,pose.roll-roll)
   worst=Math.max(error,worst)
   squared+=error**2
   count++
  }
 }
 expect(count).toBe(50)
 expect(Math.sqrt(squared/count)).toBeLessThan(.11)
 expect(worst).toBeLessThan(.22)
})
