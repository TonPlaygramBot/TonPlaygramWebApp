export type WallRow=readonly [id:number,piece:number,ax:number,az:number,bx:number,bz:number,height:number,depth:number,style:'masonry'|'concrete'|'stone',mappedHeight:boolean];
export const WALL_PANELS:readonly WallRow[];
export const WALL_SOURCE:{mappedWays:number;selectedWays:number;panels:number;sha256:string};
