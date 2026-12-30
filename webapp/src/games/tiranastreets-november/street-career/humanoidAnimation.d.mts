import type {HeldDisplayPose} from './royaleHeldMotion.mjs';
import * as T from 'three';
import type {NPC} from '../shared/engine.mjs';
export class HumanoidAnimation {
  constructor(root:T.Object3D,model:T.Object3D,clips?:T.AnimationClip[],ambientSeed?:number);
  readonly royaleStridePhase:number;
  readonly rigs:readonly {bones:Map<string,T.Bone>}[];
  readonly mixer:T.AnimationMixer;
  update(n:Partial<NPC>,time:number,dt:number,speed?:number,royaleCrouch?:number,heldDisplayPose?:HeldDisplayPose,ground?:(x:number,z:number)=>number):void;
  royaleTravel(dx:number,dz:number,heading:number,dt:number,snap:boolean):void;
  pedestrianTravel(distance:number,snap:boolean,calm?:boolean):void;
  royaleResponse(n:Partial<NPC>,time:number,snap:boolean,calm?:boolean):boolean;
  reset():void;
  dispose():void;
}
