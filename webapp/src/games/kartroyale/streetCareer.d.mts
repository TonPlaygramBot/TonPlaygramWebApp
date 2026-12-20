import type { Result } from './renderer';
import type {RaceTelemetry} from './raceTelemetry.mjs';
export interface StreetLoadout {
  kart: string;
  driver: 'turi' | 'helmet';
  paint: string;
  ammo: 'single' | 'double';
  shield: 'single' | 'double';
}
export interface StreetCareer {
  version: 1;
  completed: Record<string, boolean>;
  best: Record<string, number>;
  tasks: Record<string, string[]>;
  challenges: Record<string,string>;
  ribbons: Record<string,string>;
  resume: string | null;
  xp: number;
  loadout: StreetLoadout;
}
export type Series='series'|'return'|'cup';
export interface StageConfig {
  id:string;
  name:string;
  series?:Series;
  number?:number;
  target?:number;
  requires?:string|null;
}
export interface StreetStage {
  series:Series;
  requires?:string|null;
  challenge:{id:string;label:string;goal:number;unit:string};
  id: string;
  name: string;
  number: number;
  target: number;
  difficulty: string;
  reward: number;
}
export const STREET_CAREER_KEY: string;
export const DRIVER_STYLES: string[];
export const CAREER_PAINTS: string[];
export const RIBBON_PAINTS: {name:string;paint:string;count:number}[];
export function ribbonProgress(stage:StreetStage,place?:number,health?:number,telemetry?:RaceTelemetry):{
  rank:boolean;condition:boolean;skill:boolean;met:boolean;
};
export function careerStages(
  tracks: StageConfig[]
): StreetStage[];
export function normalizeStreetCareer(
  value: unknown,
  tracks: { id: string }[],
  karts: { id: string }[]
): StreetCareer;
export function loadStreetCareer(
  storage: Storage | undefined,
  tracks: { id: string }[],
  karts: { id: string }[]
): StreetCareer;
export function saveStreetCareer(
  storage: Storage | undefined,
  profile: StreetCareer
): boolean;
export function stageUnlocked(
  profile: StreetCareer,
  stages: StreetStage[],
  id: string
): boolean;
export function finishStreetStage(
  profile: StreetCareer,
  tracks: StageConfig[],
  karts: { id: string }[],
  id: string,
  result: Result
): { profile: StreetCareer; bonus: number; completed: boolean };
export function careerSupplies(loadout?: { ammo?: string; shield?: string }): {
  rocket: number;
  shield: number;
};
export function equipCareerSupply(
  supplies: { rocket: number; shield: number } | null,
  racer: unknown,
  kind: string
): boolean;
export function challengeProgress(stage:StreetStage,telemetry?:RaceTelemetry):{amount:number;met:boolean};
