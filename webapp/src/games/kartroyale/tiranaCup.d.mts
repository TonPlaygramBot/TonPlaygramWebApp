import type {Result} from './renderer';
export interface Round { trackId: string; order: string[] }
export interface Stage { id: string; name: string; length: number; theme: string; goal: string }
export const CUP_STAGES: Stage[];
export const CUP_GRID: string[], CUP_NAMES: string[], CUP_POINTS: number[], CUP_KEY: string;
export function readCup(): Round[];
export function saveCup(rounds: Round[]): boolean;
export function classifyCup(rounds: Round[], result: Result): Round[] | null;
export function cupStandings(rounds: Round[]): { id: string; name: string; ranks: number[]; points: number[]; total: number }[];
export function cupGrid(rounds: Round[]): string[];
