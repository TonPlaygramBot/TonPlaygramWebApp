import type {Car,State,Point} from './engine.mjs';
export function invalidateVehicleSize(car:Car):void;
export function vehicleSize(car:Car):{length:number;width:number};
export function populateTraffic(state:State,spawn:Point,vehicleClear?:(car:Car)=>boolean):void;
export function updateTraffic(state:State,dt:number,onImpact:Function):void;
export function vehicleSeparation(a:Car,b:Car):{x:number;z:number}|null;
export function trafficLaneRoute(nodeIds:number[]):Point[];
export function citySpatialGrids(state:State):{vehicles:{near(x:number,z:number,radius:number):Car[]}};
