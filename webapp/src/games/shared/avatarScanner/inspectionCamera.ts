import {Box3,MathUtils,Matrix4,Quaternion,Vector3,type Group} from 'three'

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

export function frameDirection(pivot:Group,view:Direction,photos:ReturnType<typeof readDirections>){
 const photo=view==='Left'||view==='Right'?photos[view]:undefined
 if(photo)pivot.quaternion.copy(photo.rotation)
 else pivot.rotation.set(0,fallback[view],0)
 // Pitch and roll shift the projected silhouette. Measure the rotated
 // geometry including the collar, once per preset, never per orbit frame.
 pivot.position.set(0,0,0)
 const bounds=new Box3().setFromObject(pivot,true)
 pivot.position.copy(bounds.getCenter(new Vector3())).negate()
 const extent=bounds.getSize(new Vector3())
 return .565*Math.max(extent.x,extent.y,extent.z)
}
