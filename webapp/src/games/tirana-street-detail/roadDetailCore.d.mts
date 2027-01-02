import type {GuideSignRow} from './guideSignsData.mjs';
import type {UrbanSignRow} from './urbanSignsData.mjs';
import type {JunctionNameRow} from './junctionNameData.mjs';
export type CrossingArea={x:number;z:number;dx:number;dz:number;length:number;half:number;kerb?:string};
export type Decal={kind:string;x:number;z:number;w:number;d:number;yaw:number;startSlope?:number;endSlope?:number;evidence?:string;node?:number|string;signal?:number|string;reserved?:CrossingArea};
export type Post={id:string;x:number;z:number;radius:number;height:number;evidence:string};
export type RoadDetails={
  parkCycles?:readonly unknown[];
  paintStats?:Readonly<{samples:number;cycleOwned:number;combined:number;joins:number}>;
  priorityZones?:readonly CrossingArea[];
  crossingZones?:readonly CrossingArea[];
  junctionNames?:readonly JunctionNameRow[];
  streetNames?:readonly JunctionNameRow[];
  guideSigns?:readonly GuideSignRow[];
  urbanSigns?:readonly UrbanSignRow[];
  decals:readonly Decal[];posts:readonly Post[];cycles:readonly any[];sideTracks?:readonly {a:readonly number[];b:readonly number[];width:number;side:1|-1}[];accuracy:string};
export const POST_RADIUS:number,POST_HEIGHT:number;
export function cycleClearMount<R extends readonly [string,number,number,...unknown[]]>(row:R,tracks:RoadDetails['sideTracks'],paired?:boolean):{row:R;x:number;z:number};
export function segmentDistance(x:number,z:number,a:readonly number[],b:readonly number[]):number;
export function cyclingSide(road:any,river?:readonly any[]):null|{sides:number[];evidence:string;width:number};
export function buildRoadDetails(world:any,options?:{signals?:readonly any[];river?:readonly any[];includeCycling?:boolean;includePosts?:boolean;includeCenter?:boolean;staticNetwork?:boolean;priority?:{fixtures:readonly import('../tirana-city-completion/data.mjs').Fixture[];arrows:readonly {x:number;z:number;yaw:number}[];cycles:readonly {a:number[];b:number[];width:number}[]};exclude?:(x:number,z:number,radius:number)=>boolean}):RoadDetails;
export function createPostCollider(posts:readonly Post[]):(body:{x:number;z:number},radius:number)=>boolean;

export function ribbonExclusion(track:{points:readonly any[];width:number}):(x:number,z:number,pad?:number)=>boolean;

export function streetDetailProfile(profile:'fps'|'street'|'racing'):{readonly roadY:number;readonly postY:number;readonly skipPaint:readonly string[]};
