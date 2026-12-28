import type {Object3D,Group,Bone} from 'three';
import type {NeutralDetailProfile} from './neutralDetailRoster.mjs';
type NeutralNPC={id:string;kind:string;health:number;weapon?:unknown;motion?:string;anim?:string;speed?:number};
export function neutralDetailTravel(animation:unknown,n:NeutralNPC,speed:number,travel:number,dt:number,discontinuity:boolean):number;
export function shareNeutralSkeletonPalettes(model:Object3D,source:Object3D):number;
export class NeutralDetailPose{
 constructor(root:Group,normalizer:Group,model:Object3D,bones:Map<string,Bone>,profile?:NeutralDetailProfile);
 begin(dt:number):void;
 apply(n:NeutralNPC,speed:number,dt:number,animation?:import('./humanoidAnimation.mjs').HumanoidAnimation):void;
}

