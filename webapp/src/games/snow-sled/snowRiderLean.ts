import type {SnowSledFrame} from './contracts';
/** Keep the exact authored seated contact pose envelope, brace on actual physical flight/landing. */
export function resolveSnowRiderLean(frame:SnowSledFrame,steer:number){
 const a=Math.max(-.02,Math.min(.02,Math.abs(steer)*.012+frame.speed*.00024-.008));
 const landing=Math.max(0,Math.min(1,frame.landing??0));
 return Math.max(.10,Math.min(.14,!frame.grounded?.14:(.12+a)*(1-landing)+.10*landing));
}
