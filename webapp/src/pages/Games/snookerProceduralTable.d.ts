import type { Group } from 'three';

export const SNOOKER_PROFILE_URL: string;

export interface SnookerTableOptions {
  replaceBaize?: boolean;
}

export interface LoadedSnookerProfile {
  scene: Group;
  /** Progressively replace the starter maps; unavailable for an offline GLB fallback. */
  refine(signal: AbortSignal, request?: typeof fetch): Promise<void>;
  omittedBaize: boolean;
  dispose(): void;
}

export interface LoadedSnookerGlb {
  scene: Group;
  refine?: never;
  omittedBaize?: never;
  dispose(): void;
}

export function buildSnookerProfile(
  bytes: Uint8Array,
  decode?: (blob: Blob) => Promise<ImageBitmap | HTMLImageElement>,
  options?: SnookerTableOptions
): Promise<LoadedSnookerProfile>;

export function loadSnookerTable(
  signal: AbortSignal,
  options?: SnookerTableOptions
): Promise<LoadedSnookerProfile | LoadedSnookerGlb>;
