type Point={x:number;z:number};
export const FRASHERI_PARK_ID:string;
export const FRASHERI_REFERENCES:Readonly<{park:string;kids:string;basketball:string}>;
export type FrasheriFeature=Point&{kind:'court'|'playground';w:number;d:number;yaw:number;radius:number};
export function frasheriParkFeatures(parks:readonly {id:string;category:string;ring:number[][]|null;furnishingAnchor?:Point}[],world:{roads:readonly {a:number[];b:number[];w:number}[];buildings:readonly {p:number[][]}[]},trees:readonly Point[],excluded?:(x:number,z:number,radius:number)=>boolean):FrasheriFeature[];
