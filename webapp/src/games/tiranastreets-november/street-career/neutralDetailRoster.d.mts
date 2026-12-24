import type {HumanAsset} from './humanRoster.mjs';
export const NEUTRAL_CIVILIAN_ROSTER_V1:readonly Readonly<{id:string;sha256:string;bytes:number;triangles:number;draws:number;joints:number;decodedMipMiB:number;state:string}>[];
export const NEUTRAL_DETAIL_ASSET:HumanAsset;
export const NEUTRAL_DETAIL_RECEIPT:Readonly<{bytes:number;sha256:string;triangles:number;draws:number;joints:number;shoeVerts:number}>;
export const NEUTRAL_DETAIL_VISUAL_SEED:number;
type NeutralNPC={id:string;kind:string;health:number;weapon?:unknown;motion?:string;anim?:string;speed?:number};
export function neutralCivilianPose(n:NeutralNPC,speed:number):boolean;
export function verifyNeutralDetailBytes(bytes:ArrayBuffer,subtle?:SubtleCrypto):Promise<boolean>;
export function verifyNeutralDetailRig(model:import('three').Object3D):boolean;
export class NeutralDetailReservation{
 wantsSource(manualHigh:boolean):boolean;
 isClosed():boolean;
 endScope():string|null;
 markOriginal(id:string):void;
 choose(n:NeutralNPC,baseAsset:HumanAsset,manualHigh:boolean,sourceReady:boolean,seed:number):boolean;
 fail(id:string):void;
 asset<T extends HumanAsset>(base:T):T;
}
