import type * as THREE from 'three';

export type ArenaReadout = (left:string, leftValue:string|number, right:string, rightValue:string|number, active?:number)=>void;
export interface ArenaOptions {
  /** Pass the current public match state to the physical LED ribbons. */
  readout?: (display:ArenaReadout)=>void;
  /** Public object in the rendered scene for the seated spectators to follow. */
  focusObject?: () => THREE.Object3D | null | undefined;
  game?: string;
  layout?: 'bowl' | 'gallery';
  /** Venue floor quality is chosen once when the arena opens. */
  floorPreset?: 'fhd60' | 'qhd90' | 'uhd120';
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
