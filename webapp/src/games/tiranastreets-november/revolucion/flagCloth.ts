import { PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Two printed faces share one material and draw call. The cloth animation
// displaces by local x and y, so both faces stay together through every wave.
export function flagCloth() {
  const front = new PlaneGeometry(1.26, .9, 12, 2);
  const back = front.clone().rotateY(Math.PI);
  const cloth = mergeGeometries([front, back]);
  front.dispose();
  back.dispose();
  return cloth;
}
