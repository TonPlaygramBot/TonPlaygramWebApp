// @vitest-environment node
import {expect,test} from 'vitest'
import {Box3,BoxGeometry,Euler,Group,MathUtils,Mesh,Vector3} from 'three'
import {directions,photoRotation,profileRotation,readDirections,saveDirections} from './inspectionCamera'
import {headScene} from './headViews'
import {fitCamera} from './multiView'
import topology from './topology'

// Different turns, pitch and roll. Reproject the camera measurements after
// loading the saved directions, independently of the WebGL renderer.
function sample(yaw:number,pitch:number,roll:number){
 const shape=topology.base.map(p=>new Vector3(...p).multiplyScalar(10))
 const rotation=new Euler(...[pitch,yaw,roll].map(MathUtils.degToRad) as [number,number,number],'ZXY')
 const pixels=shape.map(p=>{
  const projected=p.clone().applyEuler(rotation)
  return new Vector3(245+1.86*projected.x,-297+1.86*projected.y,0)
 })
 const pose=fitCamera(shape,pixels)
 return {rotation:photoRotation(pose),pixels,shape,pose}
}

function fixture(){
 const head=new Group(),geometry=new Group()
 geometry.name='HeadGeometry'
 const mesh=new Mesh(new BoxGeometry(.174,.241,.21))
 mesh.position.set(.014,.018,-.024)
 geometry.add(mesh)
 head.add(geometry)
 return head
}

test('both calibrated sides recover the measured projection, including pitch and roll, without drift',()=>{
 const head=fixture(),left=sample(-31,12,-7),right=sample(43,-8,4)
 saveDirections(head,{Left:left.rotation,Right:right.rotation})
 const clone=head.clone(true),stage=headScene(clone)!
 expect(Object.keys(clone.getObjectByName('HeadGeometry')!.userData)).toEqual(['photoRotations'])
 expect(left.rotation).toHaveLength(4)
 expect(readDirections(clone).Left?.degrees).toBe(31)
 expect(readDirections(clone).Right?.degrees).toBe(43)
 for(const view of ['Left','Right','Left'] as const){
  const {pixels,shape}=view==='Left'?left:right
  const half=stage.frame(view)
  const box=new Box3().setFromObject(stage.pivot,true)
  expect(box.getCenter(new Vector3()).length()).toBeLessThan(1e-6)
  expect(Math.max(box.max.x,box.max.y)).toBeLessThan(half)
  for(const i of [10,33,152,234,263,454]){
   const seen=shape[i].clone().sub(shape[1]).applyQuaternion(stage.pivot.quaternion).multiplyScalar(1.86)
   expect(seen.x).toBeCloseTo(pixels[i].x-pixels[1].x,6)
   expect(seen.y).toBeCloseTo(pixels[i].y-pixels[1].y,6)
  }
 }
 stage.frame('Front')
 expect(stage.pivot.quaternion.w).toBe(1)
 expect(head.position.length()).toBe(0)
 stage.dispose()
})

test('single-view, old and invalid scans keep the four cardinal directions',()=>{
 const head=fixture()
 expect(readDirections(head)).toEqual({})
 saveDirections(head,{Left:[NaN,0,0,1],Right:sample(-38,0,0).rotation})
 expect(readDirections(head)).toEqual({})
 const stage=headScene(head)!
 const nose=new Vector3(0,0,1)
 const expected=[[0,0,1],[-1,0,0],[1,0,0],[0,0,-1]]
 directions.forEach((view,index)=>{
  stage.frame(view)
  const axis=nose.clone().applyQuaternion(stage.pivot.quaternion)
  expect(axis.distanceTo(new Vector3(...expected[index]))).toBeLessThan(1e-6)
 })
 stage.dispose()
})

test('profile turns are relative to Front and keep asymmetric angles and roll',()=>{
 const front=sample(4,0,0).pose
 const left=sample(-24,0,5).pose,right=sample(49,0,-3).pose
 const head=fixture()
 saveDirections(head,{
  Left:profileRotation(left,front,left,front),
  Right:profileRotation(right,front,right,front)
 })
 const views=readDirections(head)
 expect(views.Left!.degrees).toBe(28)
 expect(views.Right!.degrees).toBe(45)
 const axis=new Vector3(0,1,0).applyQuaternion(views.Left!.rotation)
 expect(axis.x).toBeCloseTo(-Math.sin(MathUtils.degToRad(5)),6)
 const tilted=sample(11,13,4).pose
 expect(profileRotation(left,tilted,left,tilted)).toEqual(photoRotation(left))
})
