import type {Object3D,Group,Texture,BufferGeometry} from 'three';
export const FLAG_ART:string,FLAG_WIDTH:number,FLAG_HEIGHT:number,FLAG_COLS:number,FLAG_ROWS:number;
export type VenueFlagProfile = Readonly<{side:'left'|'right';wrist:readonly number[];grip:readonly number[];radius:number}>;
export const VENUE_FLAG_PROFILES:Readonly<Record<string,VenueFlagProfile>>;
export function createNeutralFlagGeometry():BufferGeometry;
export function updateNeutralFlagGeometry(g:BufferGeometry,time:number,direction:number,poleRadius:number,calm?:boolean):void;
export class NeutralVenueFlag {
 readonly group:Group;
 update(time:number,calm?:boolean):boolean;
 dispose():void;
}
export function createNeutralVenueFlag(model:Object3D,guestGroup:Group,assetUrl:string,textureOverride?:Texture):NeutralVenueFlag|null;
