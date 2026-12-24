import type {Object3D,Group,Bone} from 'three';
type NeutralNPC={id:string;kind:string;health:number;weapon?:unknown;motion?:string;anim?:string;speed?:number};
export function neutralDetailTravel(animation:unknown,n:NeutralNPC,speed:number,travel:number,dt:number,discontinuity:boolean):number;
export class NeutralDetailPose{
 constructor(root:Group,normalizer:Group,model:Object3D,bones:Map<string,Bone>);
 begin(dt:number):void;
 apply(n:NeutralNPC,speed:number,dt:number):void;
}
