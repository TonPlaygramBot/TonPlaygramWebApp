import * as THREE from 'three';
import {requestSoloFacadeNormalDetail} from './soloFacadeNormalDetail';

const assetRoot = '/assets/tirana-streets/environment/';

// Palette order matches CityRenderer.buildBlocks. Existing colours supply
// warm/cool variation independently of the four shared texture allocations.
const paints = [
  { file: 'solo-myslym-facade-concrete-diff.webp', metres: 4, slots: [0, 2, 5] },
  { file: 'solo-racing-facade-modern-concrete-midgray.jpg', metres: 2.09, slots: [1, 6] },
  { file: 'solo-racing-facade-light-stucco.jpg', metres: 1.8, slots: [3, 7] },
  // Surface-only crop from JoraK's 2018 Durrës/Mihal Duri photo. This is
  // a representative cool plaster, not a location-specific building wrap.
  { file: 'solo-durres-photo-blue-plaster.webp', metres: [0.82, 1.75], slots: [4] }
] as const;

type FacadeContext = {
  materials: readonly THREE.MeshStandardMaterial[];
  worldTextures: Set<THREE.Texture>;
  maxAnisotropy: number;
  isDisposed: () => boolean;
  load?: (url: string) => Promise<THREE.Texture>;
  applyAfter?: Promise<boolean>;
  budgetMs?: number;
  lateBudgetMs?: number;
  signal?: AbortSignal;
  normalDetail?: { enabled: () => boolean; load?: (url: string) => Promise<THREE.Texture> };
};

export async function loadSoloFacadeTextures({
  materials, worldTextures, maxAnisotropy, isDisposed,
  load = url => new THREE.TextureLoader().loadAsync(url), applyAfter, budgetMs = 2200, lateBudgetMs = 4500, signal, normalDetail
}: FacadeContext) {
  if (signal?.aborted || isDisposed() || !materials.length) return;
  // Keep the existing opening palette and deadline. The same four downloads
  // get one bounded chance to replace fallback after opening, never a retry.
  const decoded: (THREE.Texture | undefined)[] = new Array(paints.length);
  let accepting = true, gate: boolean | undefined;
  let release!: (ok: false) => void;
  const cancelled = new Promise<false>(resolve => { release = resolve; });
  const retire = () => {
    accepting = false;
    release(false);
    flush();
  };
  signal?.addEventListener('abort', retire, { once: true });
  const downloads = Promise.allSettled(paints.map(async ({file}, index) => {
    const texture = await load(assetRoot + file);
    if (accepting && !isDisposed()) decoded[index] = texture;
    else texture.dispose();
  }));
  const waitForDownloads = (ms: number) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<void>(resolve => { timer = setTimeout(resolve, ms); });
    return Promise.race([downloads, deadline, cancelled]).finally(() => clearTimeout(timer));
  };
  await waitForDownloads(budgetMs);
  // Start the grace clock even if the base GLB's apply gate is still pending.
  // If the GLB is slow, ready textures join the first commit, not a second pop.
  const late = waitForDownloads(lateBudgetMs).then(() => {
    accepting = false;
    if (gate !== undefined) flush();
  });
  gate = applyAfter ? await Promise.race([applyAfter.catch(() => false), cancelled]) : !signal?.aborted;
  if (!gate || isDisposed()) retire();
  else flush();
  void late.finally(() => signal?.removeEventListener('abort', retire));

  function flush() {
    const batch = decoded.splice(0, decoded.length, ...new Array<undefined>(paints.length));
    if (!gate || signal?.aborted || isDisposed()) {
      batch.forEach(texture => texture?.dispose());
      return;
    }
    commit(batch);
  }

  function commit(batch: typeof decoded) {
    for (const [i, {metres, slots}] of paints.entries()) {
      const texture = batch[i];
      if (!texture) continue;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = typeof metres === 'number'
        ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping;
      // The existing city mesh has one UV repeat per five world metres.
      if (typeof metres === 'number') texture.repeat.setScalar(5 / metres);
      else texture.repeat.set(5 / metres[0], 5 / metres[1]);
      texture.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));

      const applicable = slots.flatMap(i => materials[i] ? [materials[i]] : []);
      if (!applicable.length) { texture.dispose(); continue; }
      worldTextures.add(texture);
      for (const material of applicable) {
        const replaced = new Set([material.map, material.normalMap, material.roughnessMap]);
        material.map = texture;
        // Old bump/roughness belonged to a different brick/concrete scan.
        material.normalMap = null;
        material.roughnessMap = null;
        material.roughness = 0.86;
        material.needsUpdate = true;
        for (const previous of replaced) {
          // Baseline clone ownership is recorded by CityRenderer. Do not
          // dispose a texture if a remaining background batch still refers to it.
          if (previous && !materials.some(m =>
            m.map === previous || m.normalMap === previous || m.roughnessMap === previous
          ) && worldTextures.delete(previous)) previous.dispose();
        }
      }
      paintFamilies.set(texture, i);
      if (normalDetail?.enabled()) {
        refreshSoloFacadeNormals({materials, worldTextures, maxAnisotropy, isDisposed, normalDetail, signal}, texture);
      }
    }
  }
}

// Only the original, successfully staged albedos can opt into their matching
// normals. A graphics switch can happen during initial or late image staging.
const paintFamilies = new WeakMap<THREE.Texture, number>();
const pending = new WeakSet<THREE.Texture>();
const surfaces = [
  {paint: 0, surface: 'preconcrete', slots: [2]},
  {paint: 1, surface: 'tile', slots: [6]},
  {paint: 2, surface: 'stucco', slots: [3, 7]}
] as const;

export function refreshSoloFacadeNormals({
  materials, worldTextures, maxAnisotropy, isDisposed, normalDetail, signal
}: FacadeContext, fresh?: THREE.Texture) {
  if (!normalDetail?.enabled() || isDisposed() || signal?.aborted) return;
  for (const {paint, surface, slots} of surfaces) {
    const targets = slots.map(i => materials[i]).filter(m =>
      m?.userData.tiranaSoloFacadeOwner === true && !m.normalMap && m.map &&
      paintFamilies.get(m.map) === paint && (!fresh || m.map === fresh) &&
      (surface !== 'preconcrete' || m.userData.centralRelief === true)
    );
    const color = targets[0]?.map;
    if (!color || pending.has(color) || !worldTextures.has(color)) continue;
    pending.add(color);
    void requestSoloFacadeNormalDetail({
      surface, color, materials: targets, worldTextures, maxAnisotropy,
      enabled: normalDetail.enabled, load: normalDetail.load, isDisposed, signal
    }).finally(() => pending.delete(color));
  }
}
