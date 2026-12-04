type Point={x:number;y:number;z:number};
type Event={x:number;y?:number;z:number;toX:number;toY?:number;toZ:number;kind:string;owner:string;weapon:string;at:number};
type Clip={start:Point;end:Point};
export const REPLAY_DURATION_MS:number;
export function latestArcadeReplay(effects:Event[],owner:string,at:number):Clip|null;
export function arcadeReplayFrame(clip:Clip,elapsed:number):{target:Point;eye:Point}|null;
