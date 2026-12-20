import type { Bone, Object3D, Vector3 } from 'three';
type VaultAction={kind:string;start:number;duration:number;climb?:boolean;top?:number;lip?:{x:number;z:number}};
export function vaultPresentationWeight(action:VaultAction|null|undefined,time:number,speed?:number):number;
export function sampleVaultLimb(phase:number,side:'left'|'right',leg:boolean,out:Vector3):boolean;
export class TuriVaultPresentation{
  constructor(root:Object3D,bones:Map<string,Bone>);
  update(action:VaultAction|null|undefined,time:number,handsFree?:boolean,speed?:number):boolean;
}
