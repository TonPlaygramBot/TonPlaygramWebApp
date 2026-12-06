import type {NPC, Player, State} from '../shared/engine.mjs';
import type {StreetSimulation} from '../street-career/StreetSimulation.mjs';
export const ROYALE_ACTOR_KIND:'royale-opponent';
export function chooseRoyaleGoal(bot:{id:string;x:number;z:number;weapon?:string|null;turn?:number;skipPickup?:string|null;skipContest?:string|null;contestId?:string|null},profile:{pace:number;scan:number;engage:number;delay:number},arena:{center:{x:number;z:number};radius:number},pickups:readonly {id:string;x:number;z:number;kind?:string;collected?:boolean}[],others:readonly (NPC|Player)[],index:number):{type:'zone'|'pickup'|'contest'|'roam';point:{x:number;z:number}};
export class RoyaleMatch3D{
 constructor(sim:StreetSimulation,anchor:{x:number;z:number},options?:{seatCount?:number;avatars?:readonly string[]});
 onPlayerEliminatedBy?:(bot:NPC)=>void;
 step(dt:number):void;
 snapshot():{remaining:number;result:string|null;winnerId:string|null;playerEliminated:boolean;elapsed:number};
}
