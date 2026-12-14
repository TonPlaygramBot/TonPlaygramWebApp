import type {Storefront} from './registry.mjs';
export function nineFrontages(world:{buildings:readonly unknown[]},stores:readonly {id:string;buildingId?:string|number|null;x:number;z:number;yaw:number;width:number}[]):(Storefront & {mountHeight?:number;signHeight?:number;panelDepth?:number})[];
