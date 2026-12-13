// World-space service point on the park edge, opposite Ish-Hotel Dajti.
// The treatment bay extends west into the lawn, away from the footpath.
export const AID_POST = Object.freeze({
  x: 28.816, y: .08, z: 306.193, yaw: Math.PI/2 + Math.atan(.207),
  radius: 2.7, district: 2, name: 'Ndihma e parë · Parku Rinia'
});

export function aidPostDistance(worldPoint) {
  return Math.hypot(worldPoint.x - AID_POST.x, worldPoint.z - AID_POST.z);
}
