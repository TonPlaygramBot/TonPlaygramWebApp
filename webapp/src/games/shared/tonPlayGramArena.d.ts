import type * as THREE from 'three';

export interface ArenaOptions {
  game?: string;
  layout?: 'bowl' | 'gallery';
  /** Minimum horizontal distance from the play centre to the first row. */
  radius?: number;
  /** Local scene units per metre, e.g. fitted surface height / real height. */
  unitsPerMetre?: number;
  /** Width on X and depth on Z for a baked contact pool, in scene units. */
  tableSize?: [number, number];
  floorY?: number;
  x?: number;
  z?: number;
  /** Add a key and fill if the game has no playing lights. */
  lights?: boolean;
  three?: typeof THREE;
}
export function installTonPlayGramArena(
  scene: THREE.Scene, renderer: THREE.WebGLRenderer, options?: ArenaOptions
): { group: THREE.Group; cheer(): void; dispose(): void };
