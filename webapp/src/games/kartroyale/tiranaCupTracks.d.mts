import type {Track} from './simulation.mjs';

export const TIRANA_CUP_TRACKS: readonly Readonly<{id:string;name:string;length:number}>[];
export function makeCupTrack(id:string): Track & {lapLimit:1};
