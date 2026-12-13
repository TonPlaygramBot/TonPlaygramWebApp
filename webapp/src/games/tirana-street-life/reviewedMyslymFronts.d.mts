type Point={x:number;z:number};
type World={origin:readonly number[];buildings:readonly {id:string|number;p:readonly (readonly number[])[];h:number}[];roads:readonly {a:readonly number[];b:readonly number[];w:number;bridge?:boolean;tunnel?:boolean}[]};
type Occupied=Point&{buildingId?:string|number;name?:string|null;width?:number};
type Model=Point&{display?:import('./shopWindows.mjs').WindowPlan;trim:import('./streetModels.mjs').StreetPart[];id:string;type:string;yaw:number;width:number;parts:{shape:string;color:number;p:number[];s:number[]}[];signs:{text:string;p:number[];s:number[];bg:string;fg:string;yaw:number;plain:boolean}[]};
export const REVIEWED_MYSLYM_FRONTS:readonly {id:string;name:string;host:string;width:number;evidence:string}[];
export const REVIEWED_MYSLYM_FRONTAGE_HOSTS:ReadonlySet<string>;
export function reviewedMyslymModels(world:World,occupied?:readonly Occupied[],blocked?:((x:number,z:number,pad:number)=>boolean)|null):Model[];
