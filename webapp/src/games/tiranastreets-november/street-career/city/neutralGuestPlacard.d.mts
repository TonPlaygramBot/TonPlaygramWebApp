import type * as T from 'three';
export const NEUTRAL_PLACARD_TEXT: 'MIRATONI LIGJIN';
export interface NeutralGuestPlacard { readonly group:T.Group; update(time:number,calmMotion?:boolean):void; dispose():void; }
export function mountNeutralGuestPlacard(model:T.Object3D,id:string):NeutralGuestPlacard|null;
