import type {Track} from './simulation.mjs';
export type EdgeFixture={x:number;z:number;yaw:number;drain:boolean};
export function raceEdgeFixtures(track:Track):EdgeFixture[];
export type RaceLampSite={x:number;z:number;yaw:number;width:number;poolX:number;poolZ:number};
export function raceLampSites(track:Track,buildingClearance:(x:number,z:number)=>number,waterClearance:(x:number,z:number)=>number):RaceLampSite[];
