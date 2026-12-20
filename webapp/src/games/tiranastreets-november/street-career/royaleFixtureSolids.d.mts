import type {Fixture} from '../../tirana-city-completion/data.mjs';
export function visibleSignalPoles():Fixture[];
export function royaleFixtureSolids():IterableIterator<{id:string;fixture:true;baseY:number;h:number;minY:number;p:number[][]}>;
export function stemCandidates():ReturnType<typeof royaleFixtureSolids>;
