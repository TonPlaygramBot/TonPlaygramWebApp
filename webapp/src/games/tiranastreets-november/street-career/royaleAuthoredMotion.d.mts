import type {Bone,Object3D} from 'three';
export type RoyaleAuthoredInput={time:number;aim:number;reloadPhase?:number;weight?:number};
export function applyRoyaleAuthoredMotion(root:Object3D,bones:ReadonlyMap<string,Bone>,input:RoyaleAuthoredInput):number;
