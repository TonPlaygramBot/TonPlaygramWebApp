import type { Object3D } from 'three';
export const DETAILED_TENNIS_ID: 'neutral-detail-athletic-v1';
export const DETAILED_TENNIS_SHA: string;
export const DETAILED_TENNIS_FIT: Readonly<{along:number;inward:number;shaft:number;finger:number;thumb:number}>;
export function detailedTennisAppearance(): {id:string;name:string}|undefined;
export function dataSaverEnabled(): boolean;
export function createDetailedTennisLoader(options:{fetcher?:typeof fetch;parse:(bytes:ArrayBuffer)=>Promise<Object3D>;discard:(model:Object3D)=>void;reservation?:ReturnType<typeof import('../../config/arenaCivilianCharacters.mjs').createArenaCivilianReservation>}):{
 pending():boolean;
 load(options?:{manualOptIn?:boolean;solo?:boolean;saver?:boolean}):Promise<Object3D|null>;
 cancel():void;
};
export function discardDetailedTennisModel(model:Object3D):void;
