import type {MarketBay} from './petroMarketRow.mjs';
type Point=readonly [number,number];
type World={
 storefronts:ReadonlyArray<{id:string;buildingId?:string|null;x:number;z:number}>;
 buildings:ReadonlyArray<{id:string|number;p:ReadonlyArray<Point>;h:number}>;
 roads:ReadonlyArray<{way:string;walk:boolean;a:Point;b:Point;w?:number}>;
};
export const LEJ_LAJ_ID:'node/9124938665';
export function lejLajFrontage(world:World,blocked?:(x:number,z:number,radius:number)=>boolean):(MarketBay&{style:'lej'})|null;
export function isLejLajWall(buildingId:string|number,edge:{a:Point;b:Point}):boolean;
