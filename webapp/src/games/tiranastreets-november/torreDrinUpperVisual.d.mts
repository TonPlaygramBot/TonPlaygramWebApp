import type * as T from 'three';
import type {FacadeEdge} from '../tirana-city-source/sourceCore.mjs';
type DrinCandidate={id:string|number;name?:string|null;h:number;p?:readonly (readonly number[])[]|null;neighbourhood?:unknown;part?:unknown;special?:unknown;minHeight?:unknown;holes?:readonly unknown[]|null};
export function isTorreDrinExterior(b:DrinCandidate):boolean;
export function tintTorreDrinWalls(b:DrinCandidate,geometry:T.BufferGeometry):boolean;
export function torreDrinUpperPanes(three:typeof T,b:DrinCandidate,edges:FacadeEdge[],centres:number[]):{geometry:T.BufferGeometry;lowerCentres:number[]}|null;
