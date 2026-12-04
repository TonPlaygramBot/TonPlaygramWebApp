// Opt-in draft for terrain integration. A single triangle surface is usable
// by meshes and physics. Do not turn this on in one consumer independently:
// roads, buildings, water, collisions, cameras and races still use the old datum.
import {CITY_ELEVATION,TERRAIN_STEP,TRAVEL_BOUNDS,elevation,groundHeight} from './terrainCore.mjs';
const clamp01 = t => Math.min(1,Math.max(0,t));
const smooth = t => t*t*(3-2*t);
const SEAM = 1800;
function candidateVertex(x,z){
 const [w,n,e,s]=TRAVEL_BOUNDS;
 const distance=Math.hypot(Math.max(w-x,0,x-e),Math.max(n-z,0,z-s));
 const mix=1-smooth(clamp01(distance/SEAM));
 const current=groundHeight(x,z);
 return mix===0?current:current+mix*(elevation(x,z)-CITY_ELEVATION-current);
}
/** Read-only candidate y in the existing local vertical datum. Unlike the
 * old surface this preserves valleys below the city origin. */
export function urbanReliefHeight(x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z))throw new TypeError('Invalid urban relief coordinate');
 const s=TERRAIN_STEP,ix=Math.floor(x/s)*s,iz=Math.floor(z/s)*s,u=(x-ix)/s,v=(z-iz)/s;
 const a=candidateVertex(ix,iz),b=candidateVertex(ix+s,iz);
 const c=candidateVertex(ix,iz+s),d=candidateVertex(ix+s,iz+s);
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
