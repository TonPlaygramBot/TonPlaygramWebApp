import type {DistrictFacadeCharacter} from './districtFacadeCharacter.mjs';
export type WindowProjection={columns:number;first:number;spacing:number;max:number;size:number};
export function windowGlassWidth(bayWidth:number,maxGlass?:number):number;
export function windowBayDimensions(width:number,character?:DistrictFacadeCharacter|null):{columns:number;glassWidth:number};
export function wallWindowProjection(building:any,rows:readonly {y:number;height:number}[],width:number,character?:DistrictFacadeCharacter|null,regional?:boolean,paintNarrow?:boolean,forceBare?:boolean):WindowProjection|null;
export function windowVertex(projected:WindowProjection|null,horizontal:number,elevation:number):[number,number,number,number];

export function regionalWindowBayDimensions(width:number,character?:DistrictFacadeCharacter|null):{columns:number;glassWidth:number};
export function regionalWindowHeight(height:number,character?:DistrictFacadeCharacter|null):number;

export function civilianBuildingType(tags?:Record<string,string|undefined>):string;
export function hasCivilianWindowBays(tags?:Record<string,string|undefined>):boolean;
export function allRoof(building:any):boolean;
export function allowsGenericOpenings(building:any):boolean;
