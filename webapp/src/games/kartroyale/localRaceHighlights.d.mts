export type HighlightRoute='direct'|'alternate';
type StoragePort=Pick<Storage,'getItem'|'setItem'>;
export type RaceHighlightRacer={id:string;x:number;z:number;yaw:number;speed:number;progress:number;ai:boolean;
 groundY?:number;jumpHeight?:number;impactId?:number;collision?:number;recoveryAt?:number;waterRecovery?:number;
 retired?:boolean;disconnected?:boolean;finished?:boolean;finishTime?:number|null};
export type ReplayPose={id:string;x:number;z:number;yaw:number;speed:number;groundY:number;jumpHeight:number};
export type ReplayClip={duration:number;playerId:string;rivalId:string;frames:readonly {t:number;racers:readonly ReplayPose[]}[]};
export type LocalRaceChallenge={clean:number;target:number;complete:boolean;nextReset:number;bests:Partial<Record<HighlightRoute,number>>};
export type LocalRaceHighlightResult={weekly:LocalRaceChallenge;branchTime?:{route:HighlightRoute;time:number;best:number;improved:boolean};
 replay?:ReplayClip;saved:boolean};
export const CLEAN_OVERTAKES_TARGET:number;
export const LOCAL_RACE_HIGHLIGHTS_KEY:string;
export function readLocalRaceHighlights(storage?:StoragePort,now?:number):LocalRaceChallenge;
export function sampleLocalReplay(clip:ReplayClip,playheadSeconds:number):{time:number;racers:ReplayPose[]}|null;
export function createLocalRaceHighlights():{
 sample(elapsed:number,racers:readonly RaceHighlightRacer[],playerId:string):void;
 finish(elapsed:number,racers:readonly RaceHighlightRacer[],playerId:string,options:{mode:'branch'|'circuit';route?:HighlightRoute|null;storage?:StoragePort;now?:number}):LocalRaceHighlightResult|null;
};
