import type {Object3D,Group,Texture,BufferGeometry} from 'three';
export const FLAG_ART:string,BACA_BANNER_ART:string,FLAG_WIDTH:number,FLAG_HEIGHT:number,FLAG_COLS:number,FLAG_ROWS:number;
export type ClothSpec=Readonly<{width:number;height:number;top:number}>;
export type VenueFlagProfile = Readonly<{side:'left'|'right';wrist?:readonly number[];grip:readonly number[];radius:number;art?:string;cloth?:ClothSpec;top?:number;bottom?:number;direction?:number;placard?:boolean;twoHandWave?:boolean;holdDepth?:number;singleHandWave?:boolean;support?:Readonly<{side:'left'|'right';grip:readonly number[]}>}>;
export const VENUE_FLAG_PROFILES:Readonly<Record<string,VenueFlagProfile>>;
export const ANI_PLACARD:Readonly<{width:number;height:number;offsetX:number;offsetY:number;text:readonly string[]}>;
export function aniPlacardCanvas(canvas:HTMLCanvasElement):HTMLCanvasElement|null;
export function poleSwing(time:number):number;
export function createNeutralFlagGeometry(spec?:ClothSpec):BufferGeometry;
export function updateNeutralFlagGeometry(g:BufferGeometry,time:number,direction:number,poleRadius:number,calm?:boolean,spec?:ClothSpec):void;
export class NeutralVenueFlag {
 readonly group:Group;
 update(time:number,calm?:boolean):boolean;
 release():void;
 dispose():void;
}
export function createNeutralVenueFlag(model:Object3D,guestGroup:Group,assetUrl:string,textureOverride?:Texture):NeutralVenueFlag|null;
