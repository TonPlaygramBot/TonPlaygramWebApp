export const URBAN_ELEVATION: Readonly<{
  x: number; z: number; step: number; nx: number; nz: number; first: number;
  source: string; attribution: string;
  latitude: number; longitude: number; metresPerDegreeLat: number;
}>;
/** Absolute elevation in EGM2008 metres, clamped to the urban apron. */
export function urbanElevation(x: number, z: number): number;
export function geoToStreet(latitude: number, longitude: number): { x: number; z: number };
export function streetToGeo(x: number, z: number): { latitude: number; longitude: number };
