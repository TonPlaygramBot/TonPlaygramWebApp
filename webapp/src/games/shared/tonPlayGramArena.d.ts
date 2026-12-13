import type * as THREE from 'three';

export interface ArenaOptions {
  game?: string;
  layout?: 'bowl' | 'gallery';
  /** Horizontal distance from the play centre to the first row. */
  radius?: number;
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
