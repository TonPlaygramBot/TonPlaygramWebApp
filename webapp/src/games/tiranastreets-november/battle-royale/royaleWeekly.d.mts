export const ROYALE_WEEKLY_KEY:string;
export const ROYALE_WEEKLY_EVENT:string;
export const WEEKLY_TURI_PALETTE:'royale-ember';
export const WEEKLY_ROUNDS:2;
export const WEEKLY_PLACEMENT:5;
export const WEEKLY_SKILL_SECONDS:25;
export type RoyaleWeeklyRun=Readonly<{id:string;startedAt:number}>;
export type RoyaleWeeklyProgress=Readonly<{rounds:number;placed:boolean;unlocked:boolean;resetAt:number}>;
type StorageLike=Pick<Storage,'getItem'|'setItem'>;
export function readRoyaleWeekly(now?:number,storage?:StorageLike):RoyaleWeeklyProgress;
export function newRoyaleWeeklyRun(mode:'vs-ai'|'practice'|'online',now?:number):RoyaleWeeklyRun|null;
export function settleRoyaleWeekly(run:RoyaleWeeklyRun|null,completion:{
 source:'match-end'|'replay'|'abort';landed:boolean;playerId:string;
 snapshot:{elapsed:number;remaining:number;playerEliminated:boolean;winnerId:string|null;result:string|null};
},now?:number,storage?:StorageLike):{updated:boolean;unlockedNow:boolean;progress:RoyaleWeeklyProgress};
