export function appearanceHash(id:unknown):number;
export class CivilianPlateRegistry {
 plateFor(id:string):string;
 clear():void;
}
type PaintProfile={materials:readonly string[];colors:readonly string[]};
export const PAINT_PROFILES:Readonly<Record<string,PaintProfile>>;
export function civilianPaint(assetId:string,id:string):{materials:readonly string[];color:string}|undefined;
export const PLATE_MOUNTS:Readonly<Record<string,readonly (readonly [number,number,number,number,number])[]>>;
