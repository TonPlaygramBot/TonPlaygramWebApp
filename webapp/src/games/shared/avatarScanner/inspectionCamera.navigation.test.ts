// @vitest-environment node
import {expect,test} from 'vitest'
import {Box3,BoxGeometry,Euler,Group,MathUtils,Mesh,Vector2,Vector3} from 'three'
import {centerInspection,directions,inspectDetail,inspectionTaps,inspectionViews,photoRotation,profileRotation,readDirections,saveDirections} from './inspectionCamera'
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

test('geometry presets expose true profiles, crown and jaw without changing saved photo angles',()=>{
 const head=fixture()
 expect(inspectionViews(readDirections(head))).toEqual(['L 45°','R 45°','L 135°','R 135°','Crown','Chin'])
 saveDirections(head,{Left:sample(-34,10,-3).rotation})
 expect(inspectionViews(readDirections(head))).toEqual(['L 45°','R 45°','L 90°','L 135°','R 135°','Crown','Chin'])
 saveDirections(head,{Left:sample(-34,10,-3).rotation,Right:sample(42,-6,1).rotation})
 const stage=headScene(head)!
 try{
  stage.frame('Left')
  const calibrated=stage.pivot.quaternion.clone()
  const poses=inspectionViews(readDirections(head))
  expect(poses).toEqual(['L 45°','R 45°','L 90°','R 90°','L 135°','R 135°','Crown','Chin'])
  for(const [i,view] of poses.entries()){
   const half=stage.frame(view)
   const box=new Box3().setFromObject(stage.pivot,true)
   expect(box.getCenter(new Vector3()).length()).toBeLessThan(1e-6)
   expect(Math.max(box.max.x,box.max.y)).toBeLessThan(half)
   const forward=new Vector3(0,0,1).applyQuaternion(stage.pivot.quaternion)
   if(i<6){
    const angle=[-45,45,-90,90,-135,135][i]*Math.PI/180
    expect(forward.x).toBeCloseTo(Math.sin(angle),7)
    expect(forward.z).toBeCloseTo(Math.cos(angle),7)
   } else expect(forward.y*(i===6?-1:1)).toBeGreaterThan(.6)
  }
  stage.frame('Left')
  expect(stage.pivot.quaternion.angleTo(calibrated)).toBeLessThan(1e-6)
  expect(directions).toHaveLength(4)
 }finally{stage.dispose()}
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

test('detail inspection centres the actual hit and preserves the calibrated turn through zoom and orbit',()=>{
 const head=fixture()
 saveDirections(head,{Left:sample(-31,12,-7).rotation})
 const stage=headScene(head)!
 const {pivot,camera}=stage
 const half=stage.frame('Left'),angle=pivot.quaternion.clone()
 camera.left=-half;camera.right=half
 camera.bottom=-half*1.32;camera.top=half*1.32
 camera.updateProjectionMatrix()
 camera.updateMatrixWorld()
 const initial=camera.clone(),target=new Vector3()
 expect(inspectDetail(camera,target,pivot,true,new Vector2(.98,.98))).toBe(false)
 expect(camera.zoom).toBe(1)
 const tap=new Vector2(.31,-.28)
 expect(inspectDetail(camera,target,pivot,true,tap)).toBe(true)
 expect(camera.zoom).toBe(3)
 expect(target.z).toBeGreaterThan(0)
 const seen=target.clone().project(initial)
 camera.updateMatrixWorld()
 const centred=target.clone().project(camera)
 expect(seen.x).toBeCloseTo(tap.x,6)
 expect(seen.y).toBeCloseTo(tap.y,6)
 expect(Math.hypot(centred.x,centred.y)).toBeLessThan(1e-6)
 expect(pivot.quaternion.angleTo(angle)).toBeLessThan(1e-6)
 // Orbit while zoomed, then fit from the same direction.
 camera.position.copy(target).add(new Vector3(1,0,0))
 camera.lookAt(target)
 const turned=camera.quaternion.clone()
 expect(inspectDetail(camera,target,pivot,false)).toBe(true)
 expect(camera.quaternion.angleTo(turned)).toBeLessThan(1e-6)
 expect(camera.position.distanceTo(new Vector3(1,0,0))).toBeLessThan(1e-6)
 expect(target.length()).toBe(0)
 expect(camera.zoom).toBe(1)
 // Keyboard and pinch reset need no hit test.
 camera.position.copy(initial.position)
 camera.lookAt(target)
 expect(inspectDetail(camera,target,pivot,true)).toBe(true)
 expect(camera.zoom).toBe(3)
 centerInspection(camera,target,new Vector3(.03,-.02,.08))
 camera.zoom=.8
 centerInspection(camera,target)
 expect(camera.zoom).toBe(.8)
 expect(camera.position.distanceTo(initial.position)).toBeLessThan(1e-6)
 stage.dispose()
})

test('only nearby double taps or clicks trigger detail, never a drag, pinch or long press',()=>{
 const hits:number[][]=[]
 const record=inspectionTaps((x,y)=>hits.push([x,y]))
 const send=(type:string,timeStamp:number,x=120,pointerId=1,isPrimary=true,pointerType='touch')=>
  record({type:'pointer'+type,clientX:x,clientY:45,pointerId,pointerType,button:0,isPrimary,timeStamp})
 const tap=(t:number,x=120,id=1,kind='touch')=>{
  send('down',t,x,id,true,kind);send('up',t+50,x,id,true,kind)
 }
 tap(0);tap(130,122,2)
 tap(300);send('down',410);send('move',430,180);send('up',490)
 tap(600);send('down',740);send('down',810,150,2,false)
 send('up',820,150,2,false);send('up',830)
 tap(940);send('down',1020);send('cancel',1070)
 tap(1180);send('down',1250);send('up',1570)
 tap(1690);tap(1850,200);tap(2350,200)
 tap(2460,200,3,'mouse');tap(2560,199,3,'mouse')
 expect(hits).toEqual([[122,45],[199,45]])
})
