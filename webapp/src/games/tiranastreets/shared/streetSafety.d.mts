import type { Point } from './engine.mjs';

// Street segments use projected [x, z] coordinates, including the mutable
// number[] endpoints exposed by the shared road and bridge registries.
type Endpoint = readonly number[];

export function insideBuildingEnvelope(point: Point): boolean;
export function clearStreetPoint(point: Point, radius?: number): boolean;
export function segmentsDistance(
  a: Endpoint,
  b: Endpoint,
  c: Endpoint,
  d: Endpoint
): number;
export function clearRoadSegment(a: Endpoint, b: Endpoint, pad?: number): boolean;

// An unchanged point keeps the caller's attributes. An adjustment replaces
// its coordinates and records the original source location on the copy.
type AdjustedPoint<T extends Point> = Omit<
  T, 'x' | 'z' | 'sourceX' | 'sourceZ' | 'placement'
> & Point & {
  sourceX: number;
  sourceZ: number;
  placement: 'Adjusted to the visible road verge';
};

export function roadsidePoint<T extends Point>(
  point: T,
  radius?: number,
  force?: boolean
): T | AdjustedPoint<T> | null;
