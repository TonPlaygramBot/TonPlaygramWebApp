import data from '../assets/ludo-presentation.json';
import { createLudoMesh, createLudoMissileModel } from './ludoSharedMeshes';

// Only Ludo and its preview should depend on the full catalog.
export function createLudoBlenderModel(key: string) {
  if (key === 'missile') return createLudoMissileModel();
  return createLudoMesh(key, data.models[key as keyof typeof data.models]);
}
