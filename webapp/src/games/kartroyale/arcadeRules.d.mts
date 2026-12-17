import type { Racer, Track, Input } from './simulation.mjs';
export const DRIFT_MIN_SPEED: number;
export const DRIFT_TIERS: readonly number[];
export function driftTier(charge: number): number;
export function stepDrift(r: Racer, input: Input, dt: number): boolean;
export function boostPads(track: Track): { x: number; z: number; yaw: number; index: number; id: number; width: number; length: number }[];
export function stepBoostPads(r: Racer, track: Track, time: number, previousX?: number, previousZ?: number): void;
export function stepSlipstream(racers: Racer[], dt: number, track?: Track, captureDraft?: boolean): void;
export function raceDraftReceipt(racer: Racer): {sourceId: Racer['id']; charge:number; charging:boolean} | undefined;
