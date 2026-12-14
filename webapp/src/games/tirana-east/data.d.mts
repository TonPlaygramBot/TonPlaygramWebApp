// Projected east/south coordinates, in metres. The playable crop can leave
// entire collections empty even though the source archive contains rows.
type Point = [number,number];
type Bounds = [number,number,number,number];
type Tags = Record<string,string>;
type NamedPoint = {id:string;name:string;point:Point};
type EasternRoad = {
  id:string;way:string;nodeA:string;nodeB:string;a:Point;b:Point;w:number;
  name:string;highway:string;oneway:boolean|-1;layer:number;bridge:boolean;
  tunnel:boolean;walk:boolean;cycle:boolean;width:number|null;tags:Tags;
  access:string|null;foot:string|null;bicycle:string|null;motorVehicle:string|null;
  cycleway:string|null;cyclewayLeft:string|null;cyclewayRight:string|null;
  source:string;neighbourhood:true;eastern:true;
};
type EasternBuilding = {
  id:string;p:Point[];holes:Point[][];h:number;levels:number|null;minHeight:number;
  roofHeight:number|null;roofShape:string|null;part:boolean;tags:Tags;name:string;
  heightSource:string;heightBasis:string;source:string;neighbourhood:true;eastern:true;
};
type EasternStorefront = {
  id:string;name:string;buildingId:string;x:number;z:number;yaw:number;width:number;
  kind:string;shop:string|null;model:string;source:string;placementAccuracy:string;
};
export const EAST: {
  origin:Point;bounds:Bounds;roads:EasternRoad[];buildings:EasternBuilding[];
  districts:NamedPoint[];peaks:(NamedPoint & {elevation:number|null})[];
  places:(NamedPoint & {tags:Tags;buildingId:string|null;source:string})[];
  storefronts:EasternStorefront[];
  forests:{id:string;outer:Point[][];holes:Point[][];leaf:string|null}[];
  cable:{id:string;name:string;points:Point[];pylons:{id:string;point:Point}[];tags:Tags}[];
  water:({id:string;line:Point[];width:number}|{id:string;polygons:{outer:Point[];holes:Point[][]}[]})[];
  source:{url:string;acquiredAt:string;sha256:string;license:string;attribution:string};
  playableCoverage:{basis:string;bounds:Bounds;sourceBuildings:number;sourceRoads:number;retainedBuildings:number;retainedRoads:number};
};
