import type { Object3D } from 'three';
import type { RacketGripFit } from '../shared/racketGrip';
export const DETAILED_TENNIS_ID: 'neutral-detail-athletic-v1';
export const DETAILED_TENNIS_SHA: string;
export const DETAILED_TENNIS_FIT: Readonly<{along:number;inward:number;shaft:number;finger:number;thumb:number}>;
export const BROADBUILD_TENNIS_ID: 'neutral-detail-broadbuild-v1';
export const BROADBUILD_TENNIS_SHA:string;
export const BROADBUILD_TENNIS_FIT:Readonly<RacketGripFit>;
export const CASUAL_WOMAN_TENNIS_ID: 'neutral-detail-female-v1';
export const CASUAL_WOMAN_TENNIS_SHA:string;
export const CASUAL_WOMAN_TENNIS_FIT:Readonly<RacketGripFit>;
export function detailedTennisProfile(id?:string): {id:string;name:string;sha256:string;bytes:number;url:string;fit:Readonly<RacketGripFit>}|undefined;
export function detailedTennisAppearances(): {id:string;name:string}[];
export function detailedTennisAppearance(): {id:string;name:string}|undefined;
export function dataSaverEnabled(): boolean;
export function createDetailedTennisLoader(options:{fetcher?:typeof fetch;parse:(bytes:ArrayBuffer)=>Promise<Object3D>;discard:(model:Object3D)=>void;reservation?:ReturnType<typeof import('../../config/arenaCivilianCharacters.mjs').createArenaCivilianReservation>}):{
 pending():boolean;
 load(options?:{manualOptIn?:boolean;solo?:boolean;saver?:boolean;id?:string}):Promise<Object3D|null>;
 cancel():void;
};
export function discardDetailedTennisModel(model:Object3D):void;

export const CASUAL_CITIZEN_TENNIS_ID: 'neutral-detail-male-v1';
export const CASUAL_CITIZEN_TENNIS_SHA: string;
export const CASUAL_CITIZEN_TENNIS_FIT: Readonly<RacketGripFit>;
export function detailedTennisOpponentAppearances(): {id:string;name:string}[];
