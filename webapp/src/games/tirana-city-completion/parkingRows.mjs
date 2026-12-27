// The importer writes each run in increasing local z and rounds each centre
// independently to centimetres. Restore the common grid only within that
// rounding tolerance. Never bridge a gap, a second row or a different lot.
export function parkingRow(bays) {
  let previous;
  return bays.map(bay => {
    const {yaw, w, d} = bay;
    if (previous && previous.w === w && previous.d === d && previous.yaw === yaw) {
      const x = previous.x + Math.sin(yaw) * d;
      const z = previous.z + Math.cos(yaw) * d;
      if (Math.hypot(bay.x - x, bay.z - z) <= .015) {
        previous = {...bay, x, z};
        return previous;
      }
    }
    previous = bay;
    return bay;
  });
}

// Cuts are centimetres from the four sides of an estimated stall, in its
// local frame. A null means the remaining rectangle cannot fit a car.
export function insetBay(bay, cut) {
  if (cut === undefined) return bay;
  if (cut === null) return null;
  const [left, right, back, front] = cut;
  const u = (left - right) / 200, v = (back - front) / 200;
  const c = Math.cos(bay.yaw), s = Math.sin(bay.yaw);
  return {
    ...bay,
    x: bay.x + u * c + v * s, z: bay.z - u * s + v * c,
    w: bay.w - (left + right) / 100, d: bay.d - (front + back) / 100
  };
}
