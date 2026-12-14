export type CafeTerraceSite={id:string;buildingId:string;x:number;z:number;yaw:number;scale:number;radius:number;deckLevel?:number;underAwning?:boolean};
type Point={x:number;z:number};
export function sourceTerrace(site:unknown):boolean;
export function cafeFabric(id:string):number;
export function cafeTerraceSites(stores:unknown[],rules:{
 clear:(point:Point,pad:number)=>boolean;
 blocked?:(x:number,z:number,pad:number)=>boolean;
 avoid?:(x:number,z:number,pad:number)=>boolean;
 walks?:readonly {walk:boolean;a:number[];b:number[];w:number;bridge?:boolean;tunnel?:boolean}[];
}):CafeTerraceSite[];

export function reviewedCafeAwning(site:unknown):Readonly<{color:number;maxWidth:number;projection:number;source:string}>|null;
export const TABLE_SCALE:number, RADIUS:number;
