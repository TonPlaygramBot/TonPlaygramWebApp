export const CITY_MIX_AUDIO_FILES:Readonly<Record<'game-cues'|'motor-idle'|'motor-drive',string>>;
type Cue = {cue:string;level:number};
type MotorParams = {rate:number;gain:number;cutoff:number};
export type MotorMix = {idle:MotorParams;drive:MotorParams};
export function cityMixClip(cue:string,sequence?:number):{start:number;duration:number}|null;
export function worldCityCue(kind:string,hitKind?:string):Cue|null;
export function localCityCue(kind:string):Cue|null;
export function uniqueCityCue(previous:number|undefined,time:number):boolean;
export function recordedMotorMix(car?:{speed?:number;rpm?:number;acceleration?:number;model?:string}, weight?:number):MotorMix;
