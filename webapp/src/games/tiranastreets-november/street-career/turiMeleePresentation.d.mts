type WristTarget = [number,number,number];
import type {Bone,Object3D,Vector3} from 'three';
import type {TuriPosture} from './turiPosture.mjs';
export function poseTuriMelee(root:Object3D,bones:Map<string,Bone>,kind:'kick'|'punch',
 phase:number,contact:number,right:boolean,dt:number,posture?:TuriPosture):number|null;
export function easeTuriWristTarget(bones:Map<string,Bone>,side:'left'|'right',target:Vector3):void;
export function sampleTuriPunch(phase:number,contact:number,useRight:boolean):
 {left:WristTarget;right:WristTarget;weight:number} | null;
