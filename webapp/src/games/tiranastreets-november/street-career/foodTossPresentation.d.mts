export const FOOD_TOSS_SECONDS:number;
export type FoodTossCue={kind:string;weapon?:string;at:number};
export function isFoodToss(event:{kind:string;weapon?:string}):boolean;
export function sampleFoodToss(cue:FoodTossCue|undefined,now:number,equipped:string):{x:number;y:number;z:number;hideHeld:boolean}|undefined;
