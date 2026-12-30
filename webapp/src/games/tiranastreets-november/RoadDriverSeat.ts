import {Group, Mesh, MeshStandardMaterial, Object3D, Vector3} from 'three';
import {reach} from '../shared/seatedRig';
import {CIVILIAN_VEHICLE_MODELS, COLLECTION_BY_ID} from './shared/vehicleCollection.mjs';

// Only nearby ordinary Career drivers use this. Vehicle and driver groups
// are siblings. Align after the mixer and seated pose, using the interpolated
// body transform (including lean), not the next simulation position.
const hipOffset = new Vector3();
const pelvis = new WeakMap<Group, Object3D>();
// The city GLB uses independent IK feet under Root. Bind each foot to the
// matching shin on this driver's private clone before solving the limbs.
// Do it once. The shared pedestrian template and animation clips stay intact.
function sit(driver: Group, hips: Object3D) {
  const pivot = hips.getWorldPosition(new Vector3());
  const orientation = driver.getWorldQuaternion(driver.quaternion.clone());
  for (const side of ['L','R']) {
    const names = ['UpperLeg','LowerLeg','Foot','UpperArm','LowerArm','Wrist'].map(s => s+side);
    const joints = names.map(name => driver.getObjectByName(name));
    if (joints.some(node => !node)) continue;
    const shin = joints[1]!, foot = joints[2]!;
    if (foot.parent !== shin) shin.attach(foot);
    const goal = (x:number, y:number, z:number) => new Vector3(side==='L'?x:-x,y,z)
      .applyQuaternion(orientation).add(pivot);
    reach(driver,[names[0],names[1],names[2]],goal(.115,-.275,.49),goal(.125,.13,.57));
    reach(driver,[names[3],names[4],names[5]],goal(.15,.32,.32),goal(.25,.1,.17));
  }
}

export function seatRoadDriver(driver: Group, vehicle: Group, template: string) {
  const asset = COLLECTION_BY_ID.get(CIVILIAN_VEHICLE_MODELS[template]);
  const body = vehicle.children[0];
  if (!asset || !body) return false;
  let hips = pelvis.get(driver);
  if (!hips) {
    hips = driver.getObjectByName('Hips');
    if (!hips) return false;
    sit(driver, hips);
    pelvis.set(driver, hips);
  }
  driver.quaternion.copy(vehicle.quaternion);
  driver.position.set(0, 0, 0);
  hips.getWorldPosition(hipOffset);
  driver.parent?.worldToLocal(hipOffset);
  // Native +X forward mount passes through the GLB's centering and
  // quarter turn, then through the live vehicle wrapper exactly once.
  body.updateMatrix();
  vehicle.updateMatrix();
  driver.position.fromArray(asset.driverSeat).applyMatrix4(body.matrix)
    .applyMatrix4(vehicle.matrix).sub(hipOffset);
  return true;
}

// The Focus GLB has one shared, opaque glass slot, including the windscreen.
// Adjust just that slot once per template. Keep the body and trim opaque.
export function tintFocusGlass(root: Group) {
  root.traverse(node => {
    if (!(node instanceof Mesh) || node.name !== 'glass') return;
    const pane = node.material;
    if (!(pane instanceof MeshStandardMaterial) || pane.name !== 'Tinted automotive glass' ||
        pane.map || pane.alphaMap || pane.alphaTest > 0) return;
    pane.transparent = true;
    pane.opacity = .54;
    pane.depthWrite = false;
    pane.forceSinglePass = true;
    node.castShadow = false;
  });
}
