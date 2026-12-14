import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadCityAssetBytes } from '../tiranastreets/cityAssetBytes.mjs';
import { FUTURE_KART_BY_ID } from './futureKartConcepts.mjs';
import { vehicleAssetUrl } from './vehicleAssetConfig.mjs';

/** All production racing GLBs are self-contained. Reuse the city's bounded
 * transfer queue and cancel the owner's subscription on unmount. */
export async function loadRaceModel(loader: GLTFLoader, url: string, signal?: AbortSignal, priority = false) {
  if (!signal) return loader.loadAsync(url);
  const bytes = await loadCityAssetBytes(url, { signal, priority });
  signal.throwIfAborted();
  return loader.parseAsync(bytes, url.slice(0, url.lastIndexOf('/') + 1));
}

export async function loadRacingKartScene(loader:GLTFLoader,id:string,low=false,allowOptionalFallback=false,signal?:AbortSignal):Promise<Pick<GLTF,'scene'>> {
  signal?.throwIfAborted();
  if(FUTURE_KART_BY_ID.has(id)){
    try {
      const {buildFutureKart}=await import('./futureKartModel.mjs');
      signal?.throwIfAborted();
      return {scene:buildFutureKart(id,low)};
    } catch (error) {
      if(!allowOptionalFallback || signal?.aborted)throw error;
      // Only the requested optional art falls back, never the race state.
      console.warn('Racing concept unavailable; using the stock visual',id,error);
      return loadRaceModel(loader,vehicleAssetUrl('apex',low),signal,!low);
    }
  }
  try {
    // A selected close model takes the next free lane ahead of prefetches.
    return await loadRaceModel(loader,vehicleAssetUrl(id,low),signal,!low);
  } catch (error) {
    if (!low || !allowOptionalFallback || signal?.aborted) throw error;
    // A missing LOD can use the same kart's complete, authored rig. Keep
    // this repair in the ordinary queue and never retry a cancelled scene.
    return loadRaceModel(loader,vehicleAssetUrl(id,false),signal);
  }
}

/** Keep a fitted race rig for every opponent and instant garage switching.
 * The factory GLBs transfer in parallel. Yield between CPU-built concepts
 * so a whole collection of procedural meshes cannot block a single frame. */
export function raceRigLoads(loader: GLTFLoader, ids: string[], signal: AbortSignal) {
  let next = Promise.resolve();
  const yieldFrame = () => signal.aborted ? undefined : new Promise<void>(resolve => setTimeout(resolve,0));
  return ids.map(id => {
    const load = () => loadRacingKartScene(loader,id,true,true,signal);
    if (!FUTURE_KART_BY_ID.has(id)) return load();
    const rig = next.then(load);
    next = rig.then(yieldFrame,yieldFrame);
    return rig;
  });
}
