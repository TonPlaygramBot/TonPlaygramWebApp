import type {Player} from '../shared/engine.mjs';
export type GhostPose=Readonly<Pick<Player,'x'|'z'|'heading'|'speed'>>;
export type SessionLap=Readonly<{size:number;timeMs:number;pose(ms:number):GhostPose|null}>;
export const MAX_GHOST_SAMPLES:number;
export class TrialRecorder {
  push(ms:number,player:GhostPose,finish?:boolean):SessionLap|undefined;
}
