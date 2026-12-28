import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createArenaCivilianReservation, listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';
import { createSeatedOpponentLoader } from './seatedOpponentLoader.mjs';
import { prepareSeatedCitizen, seatedCitizenRoster } from './seatedCitizenRoster.mjs';
import { compactSeatedTextures } from './seatedDetailBudget.mjs';

// Only privately parsed models, never cached fallback templates.
function release(root) {
  const resources = new Set(), maps = new Set();
  root.removeFromParent();
  root.traverse(node => {
    if (!node.isMesh) return;
    if (node.skeleton) resources.add(node.skeleton);
    resources.add(node.geometry);
    for (const material of [node.material].flat()) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        resources.add(value);
        if (value.image?.close) maps.add(value.image);
      }
    }
  });
  for (const resource of resources) resource.dispose();
  for (const image of maps) image.close();
}

// The existing players remain responsive while we decode one GLB at a
// time. Hosts take a replacement only between actions.
export function loadLocalRivals(slug, seats, {
  device = /** @type {{deviceMemory?:number, hardwareConcurrency?:number, connection?:{saveData?:boolean, effectiveType?:string}} | undefined} */ (globalThis.navigator),
  random = Math.random,
  fetcher = /** @type {((url:string, init?:RequestInit)=>Promise<Response>) | undefined} */ (undefined),
  parse = async bytes => (await new GLTFLoader().parseAsync(bytes, '')).scene,
  resize = typeof globalThis.createImageBitmap === 'function'
} = {}) {
  if (!seats.length || !device || (device.deviceMemory && device.deviceMemory < 4) ||
      device.connection?.saveData || ['slow-2g','2g'].includes(device.connection?.effectiveType) ||
      (device.hardwareConcurrency && device.hardwareConcurrency < 4)) return null;
  const multi = resize && (!device.deviceMemory || device.deviceMemory >= 8);
  const count = Math.min(seats.length, multi ? 3 : 1);
  const racing = slug === 'kartroyale';
  const role = racing ? 'sport-local-opponent' : 'board-local-opponent';
  const profiles = racing ? listArenaCharacters(slug, role) : seatedCitizenRoster(slug, count, random);
  if (!profiles.length) return null;
  if (racing) {
    const pick = Math.floor(random() * profiles.length);
    profiles.splice(0, profiles.length, profiles[pick]);
  }
  let closed = false, loading;
  const waiting = new Map(), owned = new Set();
  const ready = (async () => {
    for (const [i, profile] of profiles.entries()) {
      if (closed) break;
      const seat = seats[i];
      loading = createSeatedOpponentLoader({
        expected: profile, actorId: slug + '-rival-' + seat, fetcher, parse, discard: release,
        reservation: createArenaCivilianReservation(slug, role)
      });
      const root = await loading.load({ manualHigh: true, solo: true, saver: false });
      loading.cancel();
      if (!root) continue;
      try {
        if (!closed) await prepareSeatedCitizen(root, profile);
        if (!closed) await compactSeatedTextures(root, profiles.length);
        if (!closed) {
          root.userData.playerCharacterId = profile.id;
          root.userData.arenaDetail = true;
          owned.add(root);
          waiting.set(seat, { root, profile });
          continue;
        }
      } catch { /* retain this seat's standard model */ }
      release(root);
    }
  })();
  return {
    ready,
    take(seat) {
      const next = waiting.get(seat);
      if (next) waiting.delete(seat);
      return next;
    },
    dispose() {
      closed = true;
      loading?.cancel();
      for (const source of owned) release(source);
      owned.clear();
      waiting.clear();
    }
  };
}

// Clones share template geometry and materials, but own a skeleton.
export function detachRival(root) {
  root?.removeFromParent();
  const skeletons = new Set();
  root?.traverse(node => { if (node.skeleton) skeletons.add(node.skeleton); });
  for (const skeleton of skeletons) skeleton.dispose();
}
