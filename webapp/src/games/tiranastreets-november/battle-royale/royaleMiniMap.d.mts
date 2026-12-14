type Point={x:number;z:number};
export function buildRoyaleMiniMapRoads(roads:readonly {a:number[];b:number[];w:number;walk:boolean;tunnel?:boolean}[],center:Point,range?:number,includeFootpaths?:boolean):{local:string;major:string;footpaths?:string};
export function royaleMapFrame(zone:Point&{radius:number;anchorX?:number;anchorZ?:number},player?:Point):Point&{zoom:number;roadX:number;roadY:number};
export function projectRoyaleMiniMap(player:Point&{heading:number},zone:Point&{radius:number;anchorX?:number;anchorZ?:number},frame?:ReturnType<typeof royaleMapFrame>):{
 x:number;y:number;heading:number;radius:number;ringX:number;ringY:number;outside:boolean;offMap:boolean
};
