import type {Object3D,Bone,Quaternion} from 'three';
type Side=Record<'clavicle'|'shoulder'|'elbow'|'wrist'|'hip'|'knee'|'ankle'|'toes',Bone>;
export type TuriBody=Record<'hips'|'spine'|'spine1'|'chest'|'neck'|'head',Bone> &
  Record<'left'|'right',Side> & Record<'neckRestInverse'|'headRestInverse'|'chestRestInverse',Quaternion>;
export type TuriPosture={settleNeck():void;steadyTorso(idleWeight:number):void};
export function mapTuriBody(root:Object3D):TuriBody|undefined;
export function createTuriPosture(root:Object3D):TuriPosture|undefined;
