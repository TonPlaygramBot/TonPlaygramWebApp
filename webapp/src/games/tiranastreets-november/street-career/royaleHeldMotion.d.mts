import type {NPC} from '../shared/engine.mjs';
import type {RoyaleAuthoredInput} from './royaleAuthoredMotion.mjs';
type Point={x:number;y:number;z:number};
export type HeldMotion={aim:number;reload:number;lower:number;pitch:number;roll:number};
export type HeldDisplayPose={origin:Point;pitch:number;length:number;left:Point;right:Point;authored?:RoyaleAuthoredInput};
export function royaleHeldMotion(id:string|undefined,previous:number,aimed:boolean,reloadPhase:number|undefined,dt:number,snap?:boolean):HeldMotion;
export function royaleNPCDisplayPose(npc:NPC,motion:HeldMotion):HeldDisplayPose;
