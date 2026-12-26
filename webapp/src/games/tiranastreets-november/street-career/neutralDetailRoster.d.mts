import type {HumanAsset} from './humanRoster.mjs';
type RosterRecord=Readonly<{id:string;sha256:string;bytes:number;triangles:number;draws:number;joints:number;decodedMipMiB:number;state:string;runtimeSha256:string;runtimeBytes:number;runtimeTriangles:number;runtimeDecodedMipMiB:number}>;
export const NEUTRAL_CIVILIAN_ROSTER_V2:readonly RosterRecord[];
export const NEUTRAL_CIVILIAN_ROSTER_V1:readonly RosterRecord[];
type Receipt=Readonly<{bytes:number;sha256:string;triangles:number;draws:number;joints:number;shoeVerts:number}>;
export type NeutralDetailProfile=Readonly<{identity:string;sourceIdentitySha:string;asset:HumanAsset;receipt:Receipt;shoe:string;proxy:readonly number[];visualSeed:number;decodedMipMiB:number}>;
export const NEUTRAL_DETAIL_PROFILES:readonly NeutralDetailProfile[];
export const NEUTRAL_DETAIL_ASSET:HumanAsset;
export const NEUTRAL_DETAIL_RECEIPT:Receipt;
export const NEUTRAL_DETAIL_VISUAL_SEED:number;
type NeutralNPC={id:string;kind:string;health:number;weapon?:unknown;motion?:string;anim?:string;speed?:number};
export function neutralDetailProfileForUrl(url:string):NeutralDetailProfile|undefined;
export function neutralCivilianPose(n:NeutralNPC,speed:number):boolean;
export function verifyNeutralDetailBytes(bytes:ArrayBuffer,profile?:NeutralDetailProfile,subtle?:SubtleCrypto):Promise<boolean>;
export function verifyNeutralDetailRig(model:import('three').Object3D,profile?:NeutralDetailProfile):boolean;
export class NeutralDetailReservation{
 wantsSource(manualHigh:boolean):boolean;
 setPreferred(identity:string|null):boolean;
 preferredIdentity():string|null;
 selectProfile(manualHigh:boolean,seed?:number):NeutralDetailProfile|null;
 selectedProfile():NeutralDetailProfile|null;
 isClosed():boolean;
 endScope():string|null;
 markOriginal(id:string):void;
 reopenAfterOffscreenCull(id:string):boolean;
 choose(n:NeutralNPC,baseAsset:HumanAsset,manualHigh:boolean,sourceReady:boolean,seed:number,reentryAllowed?:boolean):boolean;
 fail(id:string):void;
 asset<T extends HumanAsset>(base:T):T;
}
