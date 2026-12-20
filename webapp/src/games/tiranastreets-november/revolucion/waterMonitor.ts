import * as THREE from 'three';

// Distance from the trunnion to the lip, in cab space.
export const monitorReach = .87;

export function bindWaterMonitor(monitor: THREE.Mesh, jet: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>) {
  const body = monitor.parent!;
  const { start, end, bow, live } = jet.material.uniforms;
  const pivot = new THREE.Vector3(), axis = new THREE.Vector3(), forward = new THREE.Vector3(0,0,-1);
  const inverse = new THREE.Quaternion();

  // The cab rides on the suspension. The water stays in the street frame.
  // Apply the gallery's left/right reflection before aiming in mount space.
  return function aim() {
    if (!jet.visible) {
      monitor.quaternion.identity();
      return;
    }
    pivot.copy(monitor.position).applyQuaternion(body.quaternion).add(body.position);
    if (live.value) {
      // Give very short arcs enough rise to clear the roof and outlet.
      axis.copy(end.value).multiply(jet.scale).sub(pivot);
      const lift = Math.max(.22, 3 - .6 * Math.hypot(axis.x, axis.z));
      bow.value.y = Math.max(bow.value.y, (lift - axis.y) / 4);
    }
    // At u=0 the spray shader's quadratic has tangent end - start + 4*bow.
    // Sliding start along that very line keeps the tangent and splash fixed.
    axis.copy(end.value).addScaledVector(bow.value, 4).multiply(jet.scale).sub(pivot).normalize();
    start.value.copy(pivot).addScaledVector(axis, monitorReach).divide(jet.scale);
    axis.applyQuaternion(inverse.copy(body.quaternion).invert());
    monitor.quaternion.setFromUnitVectors(forward, axis);
  };
}
