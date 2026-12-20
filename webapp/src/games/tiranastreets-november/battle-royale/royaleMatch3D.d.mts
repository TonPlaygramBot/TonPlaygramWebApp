import type {NPC, Player, State} from '../shared/engine.mjs';
import type {StreetSimulation} from '../street-career/StreetSimulation.mjs';
export const ROYALE_ACTOR_KIND:'royale-opponent';
export const ROYALE_DUO_ALLY_ID:'royale-duo-ally';
export function chooseRoyaleGoal(bot:{id:string;x:number;z:number;weapon?:string|null;rounds?:number;reserve?:number;reloadEnd?:number;turn?:number;skipPickup?:string|null;skipContest?:string|null;contestId?:string|null;y?:number;zoneRepath?:number;zoneCommitted?:boolean;side?:number},profile:{pace:number;scan:number;engage:number;delay:number;zoneLead?:number;patrol?:number},arena:{center:{x:number;z:number};radius:number;shrinkSpeed?:number},pickups:readonly {id:string;x:number;z:number;y?:number;kind?:string;weapon?:string;ammo?:number;collected?:boolean}[],others:readonly (NPC|Player)[],index:number,owners?:ReadonlyMap<string,string>):{type:'zone'|'pickup'|'contest'|'roam';point:{x:number;z:number}};
export type RoyaleWalkGuide={
 degrees:number;detour:boolean;
 trail?:{points:{x:number;z:number}[];meters:number;next:{degrees:number;meters:number}|null};
};
export type RoyaleZoneBrief={cutoff?:number|null;phase:'waiting'|'closing'|'final'|'showdown-wait'|'showdown';seconds:number;final:{x:number;z:number;radius:number};outside:boolean;roundSeconds?:number;walk?:RoyaleWalkGuide|null};
export type RoyaleAlly={id:string;health:number;x:number;z:number;y:number;
 aid?:'ready'|'sharing'|'joining'|'inside'|null;pulse?:number;
 intent:string;effort:string;stamina:number;blocked:boolean;navigation?:'pivot'|'pace'|'route'|'pass'|'yield'|'trail'|null};
export class RoyaleMatch3D{
 constructor(sim:StreetSimulation,anchor:{x:number;z:number},options?:{seatCount?:number;avatars?:readonly string[];openingSeconds?:number;zoneSeed?:number;mode?:'solo'|'duo'});
 onPlayerEliminatedBy?:(bot:NPC)=>void;
 step(dt:number):void;
 cueAlly():boolean;
 zone():{x:number;z:number;radius:number;anchorX:number;anchorZ:number};
 zoneBrief():RoyaleZoneBrief;
 snapshot():{trail:import('./royaleTrail.mjs').RoyaleTrailView;relay:import('./royaleRelay.mjs').RoyaleRelayView|null;relayCount:number;relayShares:number;mode:'solo'|'duo';ally:RoyaleAlly|null;allyCue:{canCall:boolean;active:boolean;cooldown:number}|null;opponentsRemaining:number;remaining:number;result:string|null;winnerId:string|null;playerEliminated:boolean;playerExit:'rival'|'zone'|null;elapsed:number};
}
