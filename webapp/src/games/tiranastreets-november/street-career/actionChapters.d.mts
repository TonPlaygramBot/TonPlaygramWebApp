import type { Mission } from '../shared/engine.mjs';
export const ACTION_CHAPTER_IDS: readonly string[];
export function instantiateActionChapters(roadPoint: (x: number, z: number) => { x: number; z: number }): Mission[];
