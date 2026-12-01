import * as T from 'three';

/** Camera aimed over the race wheel rather than through the horizon. The actual
 * hand/wheel socket governs lower-screen framing in portrait and landscape. */
export function frameKartCockpit(
  eye: T.Vector3, look: T.Vector3, wheel: T.Vector3 | undefined, yaw: number, verticalFov: number
) {
  const x = Math.sin(yaw), z = Math.cos(yaw);
  if(wheel){
    // Set back slightly so the controls remain readable without losing the road.
    eye.x -= x * .18;
    eye.z -= z * .18;
  }
  const halfFov = T.MathUtils.degToRad(verticalFov * .5);
  const drop = wheel ? Math.max(0, eye.y-wheel.y+.075) : 0;
  const distance = wheel ? Math.max(.13, (wheel.x-eye.x)*x+(wheel.z-eye.z)*z) : 1;
  const required = Math.atan2(drop,distance) - Math.atan(Math.tan(halfFov)*.83);
  const pitch = T.MathUtils.clamp(required,.12,.52);
  look.set(eye.x+x*24, eye.y-Math.tan(pitch)*24, eye.z+z*24);
}
