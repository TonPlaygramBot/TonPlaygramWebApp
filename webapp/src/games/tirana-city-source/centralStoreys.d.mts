interface Shell { id: number | string; p: readonly (readonly number[])[]; h: number }
export function centralStoreys(building: Shell): number | null;
export function upperWindowCentres(building: Shell, start: number, end: number, step: number): number[];
