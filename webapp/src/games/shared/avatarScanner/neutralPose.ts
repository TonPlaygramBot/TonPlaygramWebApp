import {Vector3} from 'three'
import type {Point} from './portrait'

type Axes={u:Vector3,v:Vector3,w:Vector3}

// The camera maps object space onto two screen axes and a depth axis.
// Invert that rotation *before* normalising head width and height. Otherwise
// the yaw of a selfie permanently moves the tip of the nose towards one ear.
// Use the detector's relative Z here, never a fabricated profile observation.
export function neutralPose(points:Point[],width:number,height:number,axes:Axes){
 const {u,v,w}=axes
 const p=points[1]
 return points.slice(0,468).map(q=>{
  const dx=(q.x-p.x)*width,dy=(p.y-q.y)*height,dz=(p.z-q.z)*width
  return u.clone().multiplyScalar(dx).addScaledVector(v,dy).addScaledVector(w,dz)
 })
}
