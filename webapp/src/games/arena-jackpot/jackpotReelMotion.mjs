export const TAU=2*Math.PI;
export const REEL_BASE_DURATION=1140;
export const REEL_SETTLE_GAP=95;
export const REEL_END_MS=REEL_BASE_DURATION+2*REEL_SETTLE_GAP;

const unit=t=>Math.max(0,Math.min(1,t));
const integral=x=>x*x*x*(1-.5*x);

/** Ease-in, short constant-speed run, ease-out. Its velocity is continuous at both joins.
 * All three authoritative outcomes are supplied by jackpotCore. */
export function reelProgress(t) {
 const x=unit(t), a=.19, stop=.47, brake=1-stop;
 if(x===0||x===1)return x;
 const area=a*.5+(stop-a)+brake*.5;
 if(x<=a)return a*integral(x/a)/area;
 if(x<=stop)return (a*.5+x-a)/area;
 const v=(x-stop)/brake;
 return unit((a*.5+stop-a+brake*(v-integral(v)))/area);
}
export function reelTravel(from,target,i){
 const offset=((target-from)%TAU+TAU)%TAU;
 return TAU*(3+i)+offset;
}
export function reelAngle(from,distance,i,elapsed){
 return from+distance*reelProgress(elapsed/(REEL_BASE_DURATION+REEL_SETTLE_GAP*i));
}
