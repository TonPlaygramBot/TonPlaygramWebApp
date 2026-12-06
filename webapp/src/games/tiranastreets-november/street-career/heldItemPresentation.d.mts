import type { Quaternion, Vector3 } from 'three';
type Socket = {x:number;y:number;z:number};
export function cosmeticSocket(socket:Socket, rotation:Quaternion, origin:Vector3, out:Vector3):Vector3;
export function seatCosmeticProp(origin:Vector3, socket:Socket, rotation:Quaternion, solvedPalm:Vector3, scratch:Vector3):boolean;
export function supportHandRelease(phase:number):number;

export function fitCosmeticSupportSocket(target:Vector3, shoulder:Vector3, towardBody:Vector3, reach:number, maxInset:number, scratch:Vector3):number;
