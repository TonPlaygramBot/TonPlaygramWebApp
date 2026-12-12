type World={buildings:readonly {id:string;p:number[][];h:number}[]};
type Advertisement={id:string;x:number;z:number;width?:number};
export const FACADE_BILLBOARD_PROVENANCE:readonly {id:string;building:string;reference:string;secondaryReference?:string;accuracy:string}[];
export function facadeBillboardModels(world:World,existing?:readonly Advertisement[],blocked?:((x:number,z:number,radius:number)=>boolean)|null):{
 id:string;x:number;z:number;yaw:number;type:string;
 parts:{shape:string;color:number;p:number[];s:number[];awningGlow?:boolean}[];
 signs:{text:string;caption:string;p:number[];s:number[];bg:string;fg:string;yaw:number;plain:boolean;frontage:boolean;poster:string}[];
}[];
