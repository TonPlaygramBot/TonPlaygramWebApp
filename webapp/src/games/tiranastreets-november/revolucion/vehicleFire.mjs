// District-local fire state, separate from the short-lived visual effect
// pool. A second hit cannot renew a burn indefinitely. No mesh references
// survive on a vehicle or get carried into a different district.
export const burnSeconds = 9;

export function ignition(pose,hit=pose) {
  const startX=Number.isFinite(hit.x) ? hit.x : pose.x;
  const startZ=Number.isFinite(hit.z) ? hit.z : pose.z;
  return {x:pose.x, z:pose.z, yaw:pose.yaw, startX,startZ, age:0, suppression:0};
}

export function scorch(vehicle) {
  return vehicle?.charred ? 1 : vehicle?.fire ? vehicle.fire.age / burnSeconds : 0;
}

// The two service vans and every tanker share this clock. Response progress
// accumulates only while the spray reaches the vehicle.
export function advanceFire(unit,dt) {
  const fire=unit.fire;
  if (!fire) return;
  fire.age+=dt;
  if (fire.suppression<1 && fire.age<burnSeconds-1e-8) return;
  if (fire.suppression<1) unit.charred=true;
  if ('litAt' in unit) unit.litAt=-1;
  unit.fire=null;
}
