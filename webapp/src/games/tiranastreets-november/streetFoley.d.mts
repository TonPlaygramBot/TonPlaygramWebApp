export const FOLEY_SAMPLE_RATE: number;
export const FOLEY_VARIANTS: number;
export const AMBIENCE_SAMPLE_RATE: number;
export const AMBIENCE_SECONDS: number;
export function streetFoleyKey(kind: string, severity?: number): string|null;
export function streetStep(soundDistance: number, speed: number, dt: number, options?: {
  grounded?: boolean; onFoot?: boolean; paved?: boolean; rain?: number;
}): { next: number; key: string|null; gain: number };
export function synthesizeFoley(key: string, variant?: number): Float32Array<ArrayBuffer>|null;
export function synthesizeStreetBed(kind: string): Float32Array<ArrayBuffer>|null;
