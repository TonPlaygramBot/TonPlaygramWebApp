export type ArenaCivilianCharacter = Readonly<{
  id:string; label:string; name:string; url:string; modelUrl:string;
  modelUrls:readonly string[]; preserveMaterials:true; assetRole:'civilian';
  sha256:string; bytes:number; triangles:number; draws:number; joints:number;
  decodedMipMiB:number; licence:string; animationSupport:'neutral-walk-only';
}>;
export const ARENA_CIVILIAN_CHARACTERS: readonly ArenaCivilianCharacter[];
export const ARENA_CIVILIAN_LIMITS: Readonly<{sources:1;actors:1;bytes:number;triangles:number;draws:number;decodedMipMiB:number}>;
export function listArenaCharacters(slug:string,role:string): ArenaCivilianCharacter[];
export function resolveArenaCharacter<T=typeof import('./playerCharacter.js').TURI_CHARACTER>(slug:string, role:string, id:unknown, fallback?:T): ArenaCivilianCharacter|T;
export function createArenaCivilianReservation(slug:string,role:string):Readonly<{
  request(id:unknown,options?:{manualHigh?:boolean;batterySaver?:boolean;solo?:boolean}):ArenaCivilianCharacter|null;
  verifyBytes(bytes:ArrayBuffer|ArrayBufferView):Promise<boolean>;
  claim(model:import('three').Object3D,actorId:string):boolean;
  current():ArenaCivilianCharacter|null;
  close():void;
}>;
