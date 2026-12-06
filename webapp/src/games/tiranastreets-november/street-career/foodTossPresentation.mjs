import {FOOD_TOSS_WRIST} from './foodTossClip.mjs';

export const FOOD_TOSS_SECONDS=.5;
export const isFoodToss=(event)=>event.kind==='throw'&&(event.weapon==='egg'||event.weapon==='tomato');

export function sampleFoodToss(cue,now,equipped) {
 if(!cue||!isFoodToss(cue)||cue.weapon!==equipped||!Number.isFinite(now)||!Number.isFinite(cue.at))return undefined;
 const age=now-cue.at;
 if(age<0||age>=FOOD_TOSS_SECONDS)return undefined;
 const phase=age/FOOD_TOSS_SECONDS;
 const index=phase*(FOOD_TOSS_WRIST.length-1), i=Math.floor(index);
 const a=FOOD_TOSS_WRIST[i],b=FOOD_TOSS_WRIST[i+1];
 const sample=k=>a[k]+(b[k]-a[k])*(index-i);
 const ease=x=>x*x*(3-2*x);
 const weight=ease(Math.min(1,phase/.10));
 return {x:-sample(0)*.24*weight,y:sample(1)*.38*weight,z:sample(2)*.52*weight,
  hideHeld:phase<.66};
}
