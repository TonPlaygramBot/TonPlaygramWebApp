export type SouthEastBenchStyle='wood-backed'|'wood-backless'|'neutral-backless'|'metal-backed';
export type SouthEastBenchMaterial='timber'|'painted-steel'|'neutral'|'dark-frame';
export type SouthEastBenchPart=Readonly<{material:SouthEastBenchMaterial;x:number;y:number;z:number;width:number;height:number;depth:number}>;
export const SE_BENCH_STYLES: readonly SouthEastBenchStyle[];
export const SE_BENCH_PALETTE: Readonly<Record<SouthEastBenchMaterial,number>>;
export const SE_BENCH_BUDGET: Readonly<{nearRadius:number;maxInstances:number;maxBatches:number;verticesPerTriangle:number;materialCount:number;castShadow:boolean}>;
export function southEastBenchStyle(place:unknown): SouthEastBenchStyle|null;
export function southEastBenchParts(style:string,simplified?:boolean): SouthEastBenchPart[];
export function southEastBenchVariant(place:unknown,isClear?:(x:number,z:number,radius:number)=>boolean): SouthEastBenchStyle|null;
