export type ShopSite = {
  id:string; width:number; buildingId?:string; shop?:string|null; kind:string;
  visualStyle?:string; facadeEntrance?:boolean; placementMatch?:string;
};
type Room = {tile:number; flip:boolean; workshop?:number; fitting?:number};
export type WindowPlan = Room & {
  width:number; height:number; finish?:1|2|3; showcase?:number; service?:number; etching?:number; palette?:number; shelvesOnly?:boolean;
  panes:{split?:boolean;x:number;y:number;z:number;w:number;h:number;u:number;v:number;du:number;dv:number}[];
};
export function shopRoom(site:ShopSite):Room|null;
export function windowPlan(site:ShopSite,parts?:{shape:string;p:number[];s:number[];shopGlass?:boolean}[],room?:Room):WindowPlan|undefined;
import type {StreetPart} from './streetModels.mjs';
export function shopTrim(site:ShopSite & {shallowMount?:boolean},plan:WindowPlan,parts:StreetPart[]):StreetPart[];
type OpeningCheck=(id:string|number,x:number,z:number,nx:number,nz:number,width:number)=>boolean;
export function storefrontOpenings(
  sites:readonly {buildingId?:string|number|null;x:number;z:number;yaw:number;width:number}[],
  blocked?:(x:number,z:number,pad:number)=>boolean
):OpeningCheck & {upper?:OpeningCheck};
