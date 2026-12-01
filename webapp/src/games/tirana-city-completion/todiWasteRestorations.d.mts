import type {Fixture} from './data.mjs';
export function todiWasteRestorations(fixtures:readonly Fixture[],blocked?:(x:number,z:number,radius:number)=>boolean):Fixture[];
