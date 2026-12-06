export const ROYALE_LANDING_SECONDS:number;
export type RoyaleLandingSample={phase:number;weight:number};
export class RoyaleLandingCue{
 reset():void;
 sample(input:{enabled:boolean;time:number;dt:number;grounded:boolean;gliding:boolean;landUntil?:number}):RoyaleLandingSample|undefined;
}
