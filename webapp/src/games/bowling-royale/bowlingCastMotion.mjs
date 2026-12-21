export const BOWLING_CAST_WINDUP_MS=990;
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};

/** Visual choreography only. At the splice the ball is exactly at the physics sample. */
export function bowlingDeliveryPose(elapsed,x,releaseZ,radius){
 const t=clamp(elapsed/BOWLING_CAST_WINDUP_MS);
 const step=smooth(t/.76),lunge=smooth((t-.54)/.46),swing=smooth((t-.47)/.53);
 const set=smooth(t/.31);
 return {
   phase:t<.19?'set':t<.54?'approach':t<.83?'swing':t<1?'slide':'release',
   body:[x-.40,-.04-.30*lunge,releaseZ+mix(1.83,.68,step)],
   wrist:[x+.085*(1-swing),mix(.99,radius+.12,swing),releaseZ+mix(1.47+.57*set,.16,swing)],
   ball:t===1?[x,radius,releaseZ]:[x+.115*(1-swing),mix(.93,radius,swing),releaseZ+mix(1.36+.67*set,0,swing)],
   lean:.08+.41*lunge, planted:smooth((t-.72)/.14),
   gait:clamp((t-.17)/.62), pitch:.54*lunge
 };
}
