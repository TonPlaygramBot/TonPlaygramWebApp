import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FUTURE_KART_BY_ID } from './futureKartConcepts.mjs';
import { vehicleAssetUrl } from './vehicleAssetConfig.mjs';

/** The original eight still load their packed authored GLBs; the six new
 * original concepts are built once per close/LOD rig, never per frame. */
export async function loadRacingKartScene(loader:GLTFLoader,id:string,low=false):Promise<Pick<GLTF,'scene'>> {
  if(FUTURE_KART_BY_ID.has(id)){
    const {buildFutureKart}=await import('./futureKartModel.mjs');
    return {scene:buildFutureKart(id,low)};
  }
  return loader.loadAsync(vehicleAssetUrl(id,low));
}
