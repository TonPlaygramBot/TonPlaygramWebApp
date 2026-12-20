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
    if (truck.x * side <= 0 || truck.state === 'refill' || truck.offStreet || truck.visible === false) continue;
    const dz = Math.abs(person.z - truck.z);
    // A wider lay-by leaves its original walking aisle open. Only a
    // body that actually extends into the lane should narrow it.
    const aisle = Math.max(6.05, Math.abs(truck.x)-2.4);
    edge = Math.min(edge, aisle + Math.max(0, dz - 3.85) * .94);
  }
  person.x = side * Math.min(Math.abs(person.x), edge);
}

export function shieldReadiness(distance) {
  const t = Math.max(0, Math.min(1, (6 - distance) / 3.5));
  return t * t * (3 - 2 * t);
}
