import type {Point} from '../shared/engine.mjs';
type Pose=Point & {y:number};
export type RoyaleReplayFrame={eye:Pose;look:Pose;target:Pose;opponentId:string;impact:boolean;impactAge?:number};
export class RoyaleReplay {
  capture(time:number,target:Pose,opponents:readonly (Point & {y?:number;heading?:number;anim?:string;id:string;health:number})[]):void;
  start(time:number,target:Pose,opponent:Point & {y?:number;id:string}):boolean;
  canReplay():boolean;
  replayOnce():boolean;
  frame():RoyaleReplayFrame|undefined;
  step(dt:number):void;
  stop():void;
}
