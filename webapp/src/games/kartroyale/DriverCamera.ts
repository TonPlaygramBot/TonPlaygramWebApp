import {MathUtils,type PerspectiveCamera,type Vector3} from 'three';

/** Kart-mounted lens just above the nose looking back across the wheel.
 * Stay inside the footprint even on narrow streets. Height follows the deck
 * but the horizon never inherits chassis roll, head tilt or helmet motion. */
export function driverCamera(camera:PerspectiveCamera,target:Vector3,origin:Vector3,yaw:number,raised=false){
  const sin=Math.sin(yaw),cos=Math.cos(yaw),height=origin.y+(raised ? .09:0);
  const side=.26,forward=.94;
  camera.position.set(origin.x+sin*forward+cos*side,height+1.17,origin.z+cos*forward-sin*side);
  target.set(origin.x,height+.94,origin.z);
  camera.near=.045;
  camera.fov=MathUtils.clamp(MathUtils.radToDeg(2*Math.atan(.49/camera.aspect)),56,98);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

/** Rush has a rear launcher. Centre the lens above the back axle on its
 * actual firing axis, regardless of cockpit selection or chassis tumble. */
export function rushRearCamera(camera:PerspectiveCamera,target:Vector3,origin:Vector3,yaw:number){
  const x=Math.sin(yaw), z=Math.cos(yaw);
  camera.position.set(origin.x-x*.88,origin.y+1.44,origin.z-z*.88);
  target.set(origin.x-x*8,origin.y+.65,origin.z-z*8);
  camera.near=.06;
  camera.fov=MathUtils.clamp(MathUtils.radToDeg(2*Math.atan(.53/camera.aspect)),58,98);
  camera.lookAt(target);
}
