import type {Bone,Object3D} from 'three';
export function usesTuriLookImpact(root:Object3D):boolean;
export class TuriLookImpact {
  constructor(root:Object3D,bones:ReadonlyMap<string,Bone>);
  readonly posture?:import('./turiPosture.mjs').TuriPosture;
  update(input:{enabled:boolean;glanceOnly?:boolean;bodyYaw:number;lookYaw:number;lookPitch?:number;time:number;lastDamage:number;dt:number;gesture?:{right:boolean;phase:number};
    health?:number;onFoot?:boolean;groundY?:number;replayImpactAge?:number}):void;
}
