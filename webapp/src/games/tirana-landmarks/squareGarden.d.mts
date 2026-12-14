import type { CanopyTree } from '../tirana-street-life/canopyRegistry.mjs';

export type GardenPoint = [number, number];
export type GardenSeat = [number, number, number, number, number];
export type GardenStrip = [number, number, number, number, number, number, number];
export const SQUARE_GARDEN_TREES: CanopyTree[];
export const SQUARE_GARDEN_BENCH_IDS: Set<string>;
export const GARDENS: { name: string; center: GardenPoint; seats: GardenSeat[]; strips: GardenStrip[] }[];
export const SQUARE_FLAGS: { id: number; x: number; z: number; height: number; width: number }[];
