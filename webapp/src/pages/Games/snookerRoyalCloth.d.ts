import type { BufferGeometry, Mesh, MeshStandardMaterial, Object3D, ShaderMaterial } from 'three';
import type { UploadedSnookerMapping } from './snookerUploadedTable';

interface SnookerClothQuality {
  textureSize: number;
  bumpScaleMultiplier: number;
}

interface SnookerClothCapabilities {
  maxTextureSize?: number;
  getMaxAnisotropy?(): number;
}

interface SnookerClothFinish {
  clothTextureKey?: string;
}

export interface SnookerClothBinding {
  markings: Mesh<BufferGeometry, ShaderMaterial>;
  setFinish(finish?: SnookerClothFinish | null): void;
  dispose(): void;
}

export function bindSnookerCloth(
  model: Object3D,
  mapping: UploadedSnookerMapping,
  clothMat: MeshStandardMaterial,
  cushionMat: MeshStandardMaterial,
  quality: SnookerClothQuality,
  capabilities?: SnookerClothCapabilities
): SnookerClothBinding;
