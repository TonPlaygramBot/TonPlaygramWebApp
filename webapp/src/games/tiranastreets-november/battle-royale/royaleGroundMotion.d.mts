export const ROYALE_CROUCH_DEPTH: number;
export const ROYALE_CROUCH_SNAP: number;
export function stepRoyaleGroundMotion(weight:number, animation:string|undefined, dt:number, reset?:boolean): number;
export function stepRoyaleWeightTransfer(out:{pitch:number;roll:number}, vx:number, vz:number, heading:number, dt:number, reset?:boolean): {pitch:number;roll:number};
