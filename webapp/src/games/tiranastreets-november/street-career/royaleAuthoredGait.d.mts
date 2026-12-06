import type {Vector3} from 'three';
export type RoyaleAuthoredGait={kind:'walk'|'crouch'|'jog'|'sprint';phase:number;from?:'walk'|'crouch'|'jog'|'sprint';source?:ReadonlyArray<number>;mix:number;weight:number};
export function advanceRoyaleAuthoredGait(previous:RoyaleAuthoredGait|undefined,speed:number,crouch:boolean,sprint:boolean,dt:number,active?:boolean):RoyaleAuthoredGait|undefined;
export function sampleRoyaleAuthoredFoot(motion:RoyaleAuthoredGait,side:'left'|'right',dx:number,dz:number,out:Vector3):Vector3;
