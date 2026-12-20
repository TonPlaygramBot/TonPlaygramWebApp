import type {Track} from './simulation.mjs';
export type EdgeFixture={x:number;z:number;yaw:number;drain:boolean};
export function raceEdgeFixtures(track:Track):EdgeFixture[];
