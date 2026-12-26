import {LANE} from './bowlingCore.mjs';
import {BOWLING_PIN_PROFILE} from './bowlingMotion.mjs';

export const BOWLING_DISPLAY=Object.freeze({releaseZ:2.3,laneWidth:LANE.width,laneLength:LANE.length,deckCenterZ:2.3-LANE.length/2,ballRadius:LANE.ballRadius,pinHeight:.38,pinRadius:LANE.pinRadius,approachLength:5});
export const BOWLING_METRIC_PIN_PROFILE=Object.freeze(BOWLING_PIN_PROFILE.map(([r,y])=>Object.freeze([r*BOWLING_DISPLAY.pinRadius/.171,y*BOWLING_DISPLAY.pinHeight/.90])));
export const displayLaneX=x=>x;
export const displayLaneZ=z=>BOWLING_DISPLAY.releaseZ-z;
// Visual coordinates in the shared Bowling Renderer. No rules or physics use these.
export const BOWLING_VENUE=Object.freeze({
 approachY:-.04,
 deliveryStart:Object.freeze([0,-.04,4.15]),
 returnX:-2.99,
 returnTimeMs:1120,
 returnRack:Object.freeze([-2.99,.508,4.49]),
 loungeCenter:Object.freeze([-4.27,-.04,5.03]),
 heroSeat:Object.freeze([-4.077,.514,6.214]),
 heroSeatYaw:-2.980,
 rivalSeat:Object.freeze([-5.221,.514,5.762]),
 rivalSeatYaw:2.226,
 tableCenter:Object.freeze([-4.28,-.04,4.21])
});
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>x*x*(3-2*x);
const mix=(a,b,p)=>a+(b-a)*p;
const E=Object.freeze([BOWLING_VENUE.returnX,-.5,2.10]);
const L=Object.freeze([BOWLING_VENUE.returnX,.429,3.49]);
const Rack=BOWLING_VENUE.returnRack;

/** Animation-only path: dive out of the pit, traverse the enclosed conveyor,
 * then roll out of the ramp onto the open rack. Caller keeps the same Ball mesh. */
export function sampleBowlingReturn(end,progress,terminal=Rack){
 const t=clamp(progress);
 if(t<.16){
   const u=smooth(t/.16);
   return {x:end[0],y:mix(end[1],-.55,u),z:mix(end[2],end[2]-.32,u),visible:u<.44};
 }
 if(t<.60){
   const u=smooth((t-.16)/.44);
   return {x:mix(end[0],E[0],u),y:mix(-.55,E[1],u),z:mix(end[2]-.32,E[2],u),visible:false};
 }
 if(t<.82){
   const u=smooth((t-.60)/.22);
   return {x:E[0],y:mix(E[1],L[1],u),z:mix(E[2],L[2],u),visible:u>.94};
 }
 if(t<.96){
   const local=(t-.82)/.14,u=local*(2-local);
   const z=mix(L[2],terminal[2],u);
   const surface=z<4.12?.343+.020/Math.cos(.135)+Math.tan(.135)*(z-3.8):.400;
   return {x:mix(L[0],terminal[0],u),y:surface+BOWLING_DISPLAY.ballRadius,z,visible:true};
 }
 return {x:terminal[0],y:terminal[1],z:terminal[2],visible:true};
}
