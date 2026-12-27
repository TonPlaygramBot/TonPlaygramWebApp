import type { Object3D } from 'three';
import type { CharacterOption } from './options';
export const DETAILED_TT_ID: 'neutral-detail-athletic-v1';
export const DETAILED_TT_SHA: string;
export const DETAILED_TT_FIT: Readonly<{along:number;inward:number;shaft:number;finger:number;thumb:number}>;
export const CASUAL_WOMAN_TT_ID:'neutral-detail-female-v1';
export const CASUAL_WOMAN_TT_SHA:string;
export const CASUAL_WOMAN_TT_FIT: import('../shared/racketGrip').RacketGripFit;
export function isDetailedTTId(id:string):boolean;
export type DetailedTablePlayer = Readonly<{
  id: string;
  name: string;
  sha256: string;
  bytes: number;
  url: string;
  fit: import('../shared/racketGrip').RacketGripFit;
  serve: Readonly<{ lateral: number; reach: number; setback: number }>;
}>;
export function detailedTTProfile(id?:string): DetailedTablePlayer | undefined;
export function detailedLocalAppearance(id?:string): CharacterOption|undefined;
export function detailedLocalAppearances():CharacterOption[];
export function dataSaverEnabled(): boolean;
export function createDetailedLocalLoader(options:{fetcher?:typeof fetch;parse:(bytes:ArrayBuffer)=>Promise<Object3D>;discard:(model:Object3D)=>void;reservation?:ReturnType<typeof import('../../config/arenaCivilianCharacters.mjs').createArenaCivilianReservation>}):{
  pending():boolean;
  load(options?:{manualOptIn?:boolean;solo?:boolean;saver?:boolean;id?:string}):Promise<Object3D|null>;
  cancel():void;
};

export { correctCasualWomanDepth } from "../shared/casualWomanMaterialDepth.mjs";

export const BROADBUILD_TT_ID: 'neutral-detail-broadbuild-v1';
export const BROADBUILD_TT_SHA: string;
export const BROADBUILD_TT_FIT: import('../shared/racketGrip').RacketGripFit;

export const CASUAL_CITIZEN_TT_ID: 'neutral-detail-male-v1';
export const CASUAL_CITIZEN_TT_SHA: string;
export const CASUAL_CITIZEN_TT_FIT: typeof BROADBUILD_TT_FIT;
