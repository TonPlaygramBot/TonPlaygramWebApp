import type {Frame} from './renderer';
export type RacePhase = 'final' | 'launch' | 'middle' | 'draft' | 'pack' | 'defend' | 'chase';
export function racePhaseCue(frame: Frame | null): RacePhase | null;
