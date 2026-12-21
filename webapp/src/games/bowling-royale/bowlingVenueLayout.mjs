// Visual coordinates in the shared Bowling Renderer. No rules or physics use these.
export const BOWLING_VENUE=Object.freeze({
 approachY:-.04,
 deliveryStart:Object.freeze([0,-.04,4.15]),
 returnX:-2.99,
 returnTimeMs:1120,
 returnRack:Object.freeze([-2.99,.69,4.49]),
 loungeCenter:Object.freeze([-4.27,-.04,5.03]),
 rivalSeat:Object.freeze([-4.91,.47,5.78]),
 tableCenter:Object.freeze([-4.28,-.04,4.64])
});
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>x*x*(3-2*x);
const mix=(a,b,p)=>a+(b-a)*p;
const E=Object.freeze([BOWLING_VENUE.returnX,-.5,2.10]);
const L=Object.freeze([BOWLING_VENUE.returnX,.604,3.49]);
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
   return {x:mix(L[0],terminal[0],u),y:mix(L[1],terminal[1],u),z:mix(L[2],terminal[2],u),visible:true};
 }
 return {x:terminal[0],y:terminal[1],z:terminal[2],visible:true};
}
