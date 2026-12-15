import type {Road} from '../../tirana-city-source/streetAtlas.mjs';
import type {Point} from './mapCore.mjs';
export const STREET_RANGE:number;
export function nearbyStreet(segments:Road[],player:Point):{name:string;distance:number}|undefined;
export function compassHeading(heading:number):string|undefined;
