import type * as T from 'three';
export interface NeutralIrisWardrobe {readonly sleeve:T.SkinnedMesh;readonly glasses:T.Group;dispose():void;}
export function mountNeutralIrisWardrobe(model:T.Object3D,id:string):NeutralIrisWardrobe|null;
