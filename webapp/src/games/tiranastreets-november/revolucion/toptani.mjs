// Game-space metres in the existing George W. Bush frame. The mall's
// curved frontage (way 177186612) turns at local Z -43 to -48. Leave the
// travel origin at Xhorxhi Martini so existing walks and routes still join.
export const toptaniIndex = 4;
export const toptaniFocus = -43.4;

// Bush carriageway, Kalaja connector, then the Kuvendi driveway. The
// driveway begins at world (344.04,78.10). Keep the third vehicle 7.6 m
// inside it, pointing out towards the promenade, away from the crossing.
export const toptaniPosts = [
  { x:-2.03, z:-53.35, yaw:Math.PI },
  { x:12.6, z:-55.95, yaw:1.78 },
  { x:64.93828, z:-34.03157, yaw:2.506478 }
];

// Two banks across each approach, leaving a pedestrian opening on the
// existing compass line. Length follows local +X after the Y rotation.
function span(x,z,yaw,from,to) {
  const mid=(from+to)/2;
  return Object.freeze({x:x+Math.cos(yaw)*mid,z:z-Math.sin(yaw)*mid,yaw,length:to-from});
}
// 5.5 m before the driveway on the (274.75,104.16)–(344.04,78.10)
// segment of Shëtitorja Murat Toptani in the shared street graph.
const promenade={x:64.72816,z:-24.48267,yaw:.89720823};
export const toptaniRails = Object.freeze([
  span(0,-44.65,0,-6.55,-1.35),
  span(0,-44.65,0,1.35,6.8),
  span(promenade.x,promenade.z,promenade.yaw,-3.5,-1.04),
  span(promenade.x,promenade.z,promenade.yaw,1.04,3.5)
]);
