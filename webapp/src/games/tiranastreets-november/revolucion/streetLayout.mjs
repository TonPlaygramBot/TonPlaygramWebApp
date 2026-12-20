// All positions are local to the march. The two vehicles face the square,
// slightly turned inwards at opposite verges. Values are [left, right] depths.
const parking = [[23, 14], [15, 35], [39, 17], [17, 29], [53, 51]].map(([left, right], stage) =>
  [-1, 1].map((side, index) => ({
    model: /** @type {'white' | 'black'} */ ((stage + index) % 2 ? 'white' : 'black'),
    x: side * 8.45, z: -(index ? right : left), yaw: Math.PI - side * .17
  }))
);

export function parkingFor(stage) {
  return parking[stage];
}

// Taper the edge before each parked vehicle. A character running along a kerb
// slides around the rounded corner and can keep moving in either direction.
export function keepInLane(person, stage, trucks = parkingFor(stage)) {
  const side = person.x < 0 ? -1 : 1;
  // More than one occupied bay may share a verge. Use the nearest visible
  // body even when the first truck on that side is away refilling.
  let edge = 8.7;
  for (let i = 0; i < trucks.length; i++) {
    const truck = trucks[i];
    if (truck.fixedPost) continue;
    if (truck.x * side <= 0 || truck.state === 'refill' || truck.offStreet || truck.visible === false) continue;
    const dz = Math.abs(person.z - truck.z);
    // A wider lay-by leaves its original walking aisle open. Only a
    // body that actually extends into the lane should narrow it.
    const aisle = Math.max(6.05, Math.abs(truck.x)-2.4);
    edge = Math.min(edge, aisle + Math.max(0, dz - 3.85) * .94);
  }
  person.x = side * Math.min(Math.abs(person.x), edge);
  // At the corner a cab stands on the road itself. Preserve the walkable
  // space on both sides instead of squeezing the entire kerb inward.
  if (trucks[0]?.fixedPost) for (const t of trucks) {
    if (t.offStreet || t.visible===false || t.state==='refill' ||
        Math.abs(t.x-person.x)>5 || Math.abs(t.z-person.z)>5) continue;
    const c=Math.cos(t.yaw),s=Math.sin(t.yaw);
    const dx=person.x-t.x,dz=person.z-t.z;
    const x=c*dx-s*dz,z=s*dx+c*dz;
    const across=1.74-Math.abs(x),along=3.96-Math.abs(z);
    if (across<=0 || along<=0) continue;
    const u=across<along ? (x<0?-across:across) : 0;
    const v=across<along ? 0 : (z<0?-along:along);
    person.x+=c*u+s*v;
    person.z+=c*v-s*u;
  }
}

export function shieldReadiness(distance) {
  const t = Math.max(0, Math.min(1, (6 - distance) / 3.5));
  return t * t * (3 - 2 * t);
}
