import type {Racer} from './simulation.mjs';
export const LANDING_PUFF_LIMIT: number;
export function landingPuffCount(wasAirborne: boolean, racer: Racer, reduced?: boolean): number;
export function landingPuffPose(racer: Racer, index: number): [number, number, number, number, number, number];
