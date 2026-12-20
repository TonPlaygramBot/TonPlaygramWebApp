import type { Racer, Track } from './simulation.mjs';
export type RaceItemKind = 'rocket' | 'shield' | 'boost' | 'hazard' | 'tireRepair';
export interface RaceTireHazard { x:number; y:number; z:number; index:number; expiresAt:number }
export interface RaceItemCues { incoming:'rocket'|null; side?:'front'|'rear'; aim?:'front'|'rear'; frontClear?:boolean; rearClear?:boolean }
export interface RaceItemRocket { rear?:boolean; id:number; index:number; x:number; y:number; z:number; vx:number; vz:number; life:number }
export interface RaceItemPickup { id:number; x:number; z:number; yaw:number; index:number; distance:number; kind:RaceItemKind }
export const RACE_ITEM_RULES: Readonly<{pickupRadius:number;pickupCooldown:number;shieldDuration:number;boostDuration:number;rocketSpeed:number;rocketLife:number;rocketRadius:number;hitDamage:number;tumbleDuration:number;hazardLifetime:number;tireDamageDuration:number;hitSpeedFactor:number;hitImmunity:number;maxPickups:number}>;
export function raceItemPickups(track:Track):RaceItemPickup[];
export function initializeRaceItems(r:Racer):void;
export function shouldAIUseRaceItem(r:Racer,racers:Racer[],track:Track,time:number):boolean;
export function stepRaceItems(racers:Racer[],track:Track,dt:number,time:number,previousPositions?:{x:number;z:number}[]):void;
export function getRaceItemCues(r:Racer,racers:Racer[],time:number):RaceItemCues;
export interface ItemContact {id:number;x:number;y:number;z:number;yaw:number;at:number}
