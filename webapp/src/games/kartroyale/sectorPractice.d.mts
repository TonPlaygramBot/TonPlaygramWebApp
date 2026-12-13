import type {Input,Racer,Track} from './simulation.mjs';
import type {RecordedLap} from './ghostLap.mjs';
type Pose={x:number;z:number;yaw:number;y:number};
type Outcome='finished'|'retired'|'recovery'|'timeout'|null;
export interface SectorStatus {
  sector:number;target:number;elapsed:number;delta:number;remaining:number;progress:number;
  limit:number;targetSpeed:number;lift:boolean;ghost:Pose|null;outcome:Outcome;clean:boolean;
}
export interface SectorPractice {
  racer:Racer;sector:number;entry:RecordedLap;target:number;
  line:(Pose & {time:number;at:number})[];
  finish:Track['points'][number] & {index:number;metres:number};
  status(time:number):SectorStatus;
  step(input:Input,dt:number,time:number):Outcome;
  pose(time:number):Pose|null;
}
export function createSectorPractice(track:Track,entry:RecordedLap,sector:number,player:Racer):SectorPractice|null;
