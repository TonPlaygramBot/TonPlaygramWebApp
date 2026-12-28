import type * as T from 'three';
export interface NeutralGuestAccessories {
 readonly groups: readonly T.Group[];
 update(time:number,calmMotion?:boolean):void;
 dispose():void;
}
export function mountNeutralGuestAccessories(model:T.Object3D,guestId:string):NeutralGuestAccessories|null;
