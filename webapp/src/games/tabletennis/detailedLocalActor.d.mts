import type { Object3D } from 'three';
import type { CharacterOption } from './options';
export const DETAILED_TT_ID: 'neutral-detail-athletic-v1';
export const DETAILED_TT_SHA: string;
export const DETAILED_TT_FIT: Readonly<{along:number;inward:number;shaft:number;finger:number;thumb:number}>;
export function detailedLocalAppearance(): CharacterOption|undefined;
export function dataSaverEnabled(): boolean;
export function createDetailedLocalLoader(options:{fetcher?:typeof fetch;parse:(bytes:ArrayBuffer)=>Promise<Object3D>;discard:(model:Object3D)=>void;reservation?:ReturnType<typeof import('../../config/arenaCivilianCharacters.mjs').createArenaCivilianReservation>}):{
  pending():boolean;
  load(options?:{manualOptIn?:boolean;solo?:boolean;saver?:boolean}):Promise<Object3D|null>;
  cancel():void;
};
