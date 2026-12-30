import {Box3,MathUtils,Matrix4,Quaternion,Raycaster,type Vector2,Vector3,type Group,type OrthographicCamera} from 'three'

export const directions=['Front','Left','Right','Back'] as const
export type Direction=typeof directions[number]
export type PhotoRotations=Partial<Record<'Left'|'Right',number[]>>

// The measured camera projects each point onto u and v. Rotate the preview
// copy into those axes, leaving the orbit camera upright for subsequent drag.
// Only four rotation components per side are needed, even for a tilted shot.
type Axes={u:Vector3,v:Vector3,w:Vector3}
export function photoRotation({u,v,w}:Axes){
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(u,v,w)).invert().normalize().toArray()
}

// The inspector displays Front at zero. Measure each turn relative to that
// same frame. Both solves share a subject-specific bias (e.g. an asymmetric
// nose), while the depth-refined fit can slightly compress oblique angles.
// Keep the actual camera axes for projecting textures onto the mesh.
export function profileRotation(side:Axes,front:Axes,initial:Axes,reference:Axes){
 const pose=(axes:Axes)=>new Quaternion().fromArray(photoRotation(axes))
 const fitted=pose(side),turn=fitted.clone().multiply(pose(front).invert())
 const prior=pose(initial).multiply(pose(reference).invert())
 if(turn.angleTo(prior)<MathUtils.degToRad(8))turn.slerp(prior,.5)
 const axis=new Vector3(0,0,1).applyQuaternion(turn.clone().invert())
 // A distinctly tilted or off-centre front should not override the measured profile.
 if(turn.angleTo(fitted)>MathUtils.degToRad(8)||axis.z<=.12||axis.x*side.w.x<=0)return fitted.toArray()
 return turn.normalize().toArray()
}

export function saveDirections(head:Group,rotations?:PhotoRotations){
 const root=head.getObjectByName('HeadGeometry')
 if(root&&rotations)root.userData.photoRotations=rotations
}

export function readDirections(head:Group){
 const stored=head.getObjectByName('HeadGeometry')?.userData.photoRotations
 const result:Partial<Record<'Left'|'Right',{rotation:Quaternion,degrees:number}>>={}
 for(const key of ['Left','Right'] as const){
  const values=stored?.[key]
  if(!Array.isArray(values)||values.length!==4||!values.every(Number.isFinite))continue
  const rotation=new Quaternion().fromArray(values)
  if(Math.abs(rotation.lengthSq()-1)>.001)continue
  rotation.normalize()
  const w=new Vector3(0,0,1).applyQuaternion(rotation.clone().invert())
  const degrees=Math.round(MathUtils.radToDeg(Math.atan2(-w.x,w.z)))
  if(w.z>.12&&(key==='Left'?degrees<0:degrees>0))result[key]={rotation,degrees:Math.abs(degrees)}
 }
 return result
}

const fallback={Front:0,Left:-Math.PI/2,Right:Math.PI/2,Back:Math.PI}

// Inspection only. Keep the four calibrated previews and saved rotations
// independent of these fixed views, even after reloading an older scan.
const sections={
 'L 45°':[0,-45],'R 45°':[0,45],'L 90°':[0,-90],'R 90°':[0,90],
 'L 135°':[0,-135],'R 135°':[0,135],Crown:[50,0],Chin:[-40,0]
}
export type InspectionView=Direction|keyof typeof sections
export function inspectionViews(photos:ReturnType<typeof readDirections>){
 const views:InspectionView[]=['L 45°','R 45°']
 if(photos.Left)views.push('L 90°')
 if(photos.Right)views.push('R 90°')
 views.push('L 135°','R 135°','Crown','Chin')
 return views
}
export function isDirection(view:InspectionView):view is Direction{
 return directions.some(direction=>direction===view)
}

export function frameDirection(pivot:Group,view:InspectionView,photos:ReturnType<typeof readDirections>){
 const photo=view==='Left'||view==='Right'?photos[view]:undefined
 if(photo)pivot.quaternion.copy(photo.rotation)
 else if(isDirection(view))pivot.rotation.set(0,fallback[view],0)
 else{
  const [pitch,yaw]=sections[view]
  pivot.rotation.set(MathUtils.degToRad(pitch),MathUtils.degToRad(yaw),0)
 }
 // Pitch and roll shift the projected silhouette. Measure the rotated
 // geometry including the collar, once per preset, never per orbit frame.
 pivot.position.set(0,0,0)
 const bounds=new Box3().setFromObject(pivot,true)
 pivot.position.copy(bounds.getCenter(new Vector3())).negate()
 const extent=bounds.getSize(new Vector3())
 return .565*Math.max(extent.x,extent.y,extent.z)
}

// Shift camera and orbit centre by the same amount so magnifying a detail
// never changes the measured photo angle. The hit is the new orbit pivot,
// even after switching between photo, shape and wireframe.
export function centerInspection(camera:OrthographicCamera,target:Vector3,point?:Vector3){
 camera.position.sub(target)
 target.set(0,0,0)
 if(point){
  target.copy(point)
  camera.position.add(point)
 }
}

export function inspectDetail(camera:OrthographicCamera,target:Vector3,pivot:Group,zoomIn:boolean,ndc?:Vector2){
 let point:Vector3|undefined
 if(zoomIn&&ndc){
  // Only pick on a deliberate double tap. Background taps do nothing.
  const ray=new Raycaster()
  camera.updateMatrixWorld()
  pivot.updateWorldMatrix(true,true)
  ray.setFromCamera(ndc,camera)
  point=ray.intersectObject(pivot,true).find(hit=>hit.object.visible)?.point
  if(!point)return false
 }
 centerInspection(camera,target,point)
 camera.zoom=zoomIn?3:1
 camera.updateProjectionMatrix()
 return true
}

type Tap=Pick<PointerEvent,'type'|'timeStamp'|'pointerId'|'pointerType'|'button'|'isPrimary'|'clientX'|'clientY'>

// Observe pointer events without capturing or preventing OrbitControls input.
// Native double-click is not reliable on touch and may follow a pinch.
export function inspectionTaps(inspect:(x:number,y:number)=>void){
 let down:Tap|undefined,last:Tap|undefined
 const distance=(a:Tap,b:Tap)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
 return (event:Tap)=>{
  if(event.type==='pointerdown'&&!down&&event.isPrimary&&event.button===0){
   down=event
   return
  }
  if(!down)return
  if(event.type==='pointercancel'||event.type==='pointerdown'||event.pointerId!==down.pointerId||
     distance(down,event)>9||event.timeStamp-down.timeStamp>300){
   down=last=undefined
   return
  }
  if(event.type!=='pointerup')return
  down=undefined
  if(last&&event.pointerType===last.pointerType&&event.timeStamp-last.timeStamp<=360&&distance(last,event)<=24){
   last=undefined
   inspect(event.clientX,event.clientY)
  }else last=event
 }
}
