export const TRADE_SIGN_LIMIT:Readonly<{near:number;battery:number;range:number;batteryRange:number}>;
type Site={width?:number;name?:string;kind?:string;category?:string;shop?:string;buildingId?:string|number|null;shallowMount?:unknown;facadeEntrance?:unknown;visualStyle?:unknown;placementMatch?:string};
type Face={text:string;caption?:string;p:number[];yaw:number};
export function tradeSignFor(site:Site,face?:Face):{kind:'Pharmacy'|'Barber';x:number;y:number;z:number;depth:number}|null;
export function localFoodSign(site:Site,face?:Face):{bg:string;fg:string;caption:string;frontage:true}|null;
export function floraWallSign(world:{buildings:readonly {id:string|number;p:readonly (readonly number[])[]}[]}):{
 id:string;x:number;z:number;yaw:number;type:string;
 parts:{shape:string;color:number;p:number[];s:number[]}[];
 signs:{text:string;p:number[];s:number[];bg:string;fg:string;yaw:number;caption:string;frontage:boolean;plain:boolean}[];
}|null;
