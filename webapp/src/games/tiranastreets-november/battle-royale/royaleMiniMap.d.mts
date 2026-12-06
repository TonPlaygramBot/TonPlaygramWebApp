type Point={x:number;z:number};
export function buildRoyaleMiniMapRoads(roads:readonly {a:number[];b:number[];w:number;walk:boolean;tunnel?:boolean}[],center:Point):{local:string;major:string};
export function projectRoyaleMiniMap(player:Point&{heading:number},zone:Point&{radius:number}):{
 x:number;y:number;heading:number;radius:number;outside:boolean;offMap:boolean
};
