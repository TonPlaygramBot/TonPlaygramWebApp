// Original gameplay fit for the south-facing public stair of the native model.
// Coordinates are relative to the saved Pyramid landmark; no world-origin change.
export const PYRAMID_SOUTH_STAIR=Object.freeze({foot:29.3,landing:7.3,steps:94,low:.16,high:18.8,halfWidth:2.85,approach:59});
const s=PYRAMID_SOUTH_STAIR;
export function pyramidStairTread(i) {
  const run=(s.foot-s.landing)/s.steps;
  return {z:s.foot-run*(i+.5),run,y:s.low+(s.high-s.low)*i/(s.steps-1)};
}
export function pyramidSouthStairHeight(landmark,x,z) {
  if(!landmark||Math.abs(x-landmark.x)>s.approach+1||Math.abs(z-landmark.z)>s.approach+1)return undefined;
  const dx=x-landmark.x,dz=z-landmark.z,c=Math.cos(landmark.yaw),sin=Math.sin(landmark.yaw);
  const u=dx*c-dz*sin,v=dx*sin+dz*c;
  // Keep the capsule away from the visual edges and the other roof pavilions.
  if(Math.abs(u)>s.halfWidth-.38||v<.15||v>s.approach)return undefined;
  if(v>=s.foot)return .08;
  if(v<=s.landing)return landmark.groundY+s.high;
  const i=Math.min(s.steps-1,Math.floor((s.foot-v)/(s.foot-s.landing)*s.steps));
  return landmark.groundY+pyramidStairTread(i).y;
}
export function isWalkablePyramidTread(floor,y,step=.28){
  return floor!==undefined&&y>=floor-step-.001&&y<=floor+.55;
}

/** A game-only transition to the existing virtual interiors from the plaza.
 * The doorway is not inferred from or presented as an exact surveyed plan. */
export function canEnterPyramidHall(landmark,player,body) {
  if(!landmark||!player||!body?.grounded||!Number.isFinite(body.y)||Math.abs(body.y-.08)>.35||
     player.carId||player.aircraftId||player.arrest||player.finished||player.failed||!(player.health>0))return false;
  const dx=player.x-landmark.x,dz=player.z-landmark.z,c=Math.cos(landmark.yaw),s=Math.sin(landmark.yaw);
  const u=dx*c-dz*s,v=dx*s+dz*c;
  return Math.abs(u)<2.8&&v>=33&&v<=40;
}
