type Point = {x:number;z:number};
export type Booth = Point & {id:string;yaw:number};
type Place = {id:string;tags?:{shop?:string};point?:readonly number[];p?:readonly number[]};
type Exclude = (x:number,z:number,pad:number)=>boolean;
type World = {
  roads:readonly {a:readonly number[];b:readonly number[];w:number;bridge?:boolean;tunnel?:boolean;layer?:number;walk?:boolean;cycle?:boolean}[];
  buildings:readonly {p:readonly (readonly number[])[]}[];
  waterAreas?:readonly {polygons:readonly {outer:readonly (readonly number[])[]}[]}[];
};
type Clearance = {street:number;walk:number};
type Pilot = Booth & {
  source:string;visual:string;accuracy:string;cabinet:Point;radii:[number,number];
  kioskClearance:Clearance;coolerClearance:Clearance;
};
export function selectStreetKioskPilot(world:World,places:readonly Place[],exclude?:Exclude,variant?:'nena-tereza'|'myslym-shyri'):Pilot|null;
export const BOOTH_RADIUS:number;
export const BOOTH_PINS:readonly Booth[];
export function boothClearance(site:Point,world:World,exclude?:Exclude):Clearance|null;
export function mappedKiosks(places:readonly Place[],exclude?:Exclude):Booth[];
