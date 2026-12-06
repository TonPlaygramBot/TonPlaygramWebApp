import type {Bone,Object3D} from 'three';
export type RoyaleAuthoredInput={time:number;aim:number;reloadPhase?:number;weight?:number};
export function applyRoyaleAuthoredMotion(root:Object3D,bones:ReadonlyMap<string,Bone>,input:RoyaleAuthoredInput):number;

export function applyRoyaleTraversalAccent(root:Object3D,bones:ReadonlyMap<string,Bone>,kind:'land'|'crouch',progress:number,weight:number):number;
export function royaleCrouchPhase(time:number):number;
export function applyRoyaleAthleticAccent(root:Object3D,bones:ReadonlyMap<string,Bone>,kind:'takeoff'|'air',progress:number,weight:number):number;
