export const shopCanvasMount:Readonly<{rolled:number;open:number}>;
export type StreetPart={transitFinish?:'deck'|'slat';shape:string;color:number;p:number[];s:number[];pitch?:number;surface?:0|1;awningGlow?:boolean;shopGlass?:boolean;doorPull?:boolean;westFurniture?:boolean};
export type StreetSign={text:string;p:number[];s:number[];bg:string;fg:string;yaw:number;atlas?:number;westMark?:boolean;busMark?:boolean;platform?:number;diagramX?:number};
export type StreetModel={id:string;x:number;z:number;yaw:number;type:string;parts:StreetPart[];signs:StreetSign[]};
export function buildStreetModel(site:unknown,type:string):StreetModel;
export function nearbyIndex<T extends {x:number;z:number}>(items:T[],cellSize?:number):(viewer:{x:number;z:number},radius:number,limit:number)=>T[];
export function districtFrontageStyle(site:unknown):'petro'|'lana'|'blloku'|'myslym'|'westCorridor'|'dibra'|'northCorridor'|'eastCorridor'|'market'|'promenade'|'castle'|'bush'|'villas'|null;

export function retailSurfaceEligible(site:unknown,type:string):boolean;
export function retailDoor(site:{width:number;shop?:string|null;kind:string}):{
 civic:boolean;medical:boolean;grocery:boolean;centerDoor:boolean;doorX:number;doorW:number;
};
