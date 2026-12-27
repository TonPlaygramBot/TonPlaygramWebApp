import * as THREE from 'three';

export type SnowQuality = 'mobile' | 'high';
export type SnowMaterialStatus = 'loading' | 'ready' | 'failed' | 'disposed';
type SnowTextureLoader = (url: string) => Promise<THREE.Texture>;
type Options = {
  renderer?: THREE.WebGLRenderer;
  quality?: SnowQuality;
  // Only the actual host's measured additional texture allowance may
  // authorize the high variant. Target Hz / device DPR is not a budget.
  maxTextureBytes?: number;
  loadTexture?: SnowTextureLoader;
  timeoutMs?: number;
};
export const SNOW_TILE_METRES = 2;
export const SNOW_TEXTURE_BYTES = Object.freeze({ mobile: 8388600, high: 33554424 });
// 6 distinct RGBA8 images, full mip chains, no displacement texture at runtime.
const ROOT = '/assets/snow-sled/';
const names = [
  ['fresh', 'color', 'jpg'], ['fresh', 'normal', 'webp'], ['fresh', 'roughness', 'webp'],
  ['packed', 'color', 'jpg'], ['packed', 'normal', 'webp'], ['packed', 'roughness', 'webp']
] as const;
export function snowTexturePaths(quality: SnowQuality) {
  const size = quality === 'high' ? 1024 : 512;
  return names.map(([kind, channel, ext]) => ROOT + kind + '-' + channel + '-' + size + '.' + ext);
}
export function resolveSnowQuality(quality: SnowQuality = 'mobile', renderer?: THREE.WebGLRenderer, maxTextureBytes?: number): SnowQuality {
  return quality === 'high' && typeof maxTextureBytes === 'number' && Number.isFinite(maxTextureBytes) &&
    maxTextureBytes >= SNOW_TEXTURE_BYTES.high &&
    !!renderer?.capabilities?.isWebGL2 && renderer.capabilities.maxTextureSize >= 1024
    ? 'high' : 'mobile';
}
// The scene owns this set. Ground UV is already world metres / 2m; no
// per-object texture scaling, global cache, scene mutation or physics.
export function createSnowMaterials(options: Options = {}) {
  const quality = resolveSnowQuality(options.quality, options.renderer, options.maxTextureBytes);
  const size = quality === 'high' ? 1024 : 512;
  const fresh = new THREE.MeshStandardMaterial({
    name: 'Snow Sled · fresh photographed powder', color: 0xe4ecf6,
    roughness: 1, metalness: 0, normalScale: new THREE.Vector2(.38, .38)
  });
  const compacted = new THREE.MeshStandardMaterial({
    name: 'Snow Sled · compact photographed track', color: 0xb7c5d5,
    roughness: .78, metalness: 0, normalScale: new THREE.Vector2(.20, .20)
  });
  const urls = snowTexturePaths(quality);
  const loader = options.loadTexture ?? ((url: string) => new THREE.TextureLoader().loadAsync(url));
  let status: SnowMaterialStatus = 'loading';
  const owned = new Set<THREE.Texture>(), released = new WeakSet<THREE.Texture>();
  const releasedImages = new WeakSet<object>();
  const loaded: THREE.Texture[] = [];
  let settle!: (result: boolean) => void;
  const ready = new Promise<boolean>(resolve => { settle = resolve; });
  let timer: ReturnType<typeof setTimeout> | undefined;
  function release(t: THREE.Texture) {
    if (released.has(t)) return;
    released.add(t); owned.delete(t); t.dispose();
    const image = t.source?.data as { close?: () => void } | undefined;
    if (image && typeof image.close === 'function' && !releasedImages.has(image) &&
        ![...owned].some(other => other.source?.data === image)) {
      releasedImages.add(image); image.close();
    }
  }
  function clear() { if (timer !== undefined) { clearTimeout(timer); timer = undefined; } }
  function fail() {
    if (status !== 'loading') return;
    status = 'failed'; clear();
    for (const t of [...owned]) release(t);
    settle(false);
  }
  function dispose() {
    if (status === 'disposed') return;
    if (status === 'loading') settle(false);
    status = 'disposed'; clear();
    for (const t of [...owned]) release(t);
    fresh.dispose(); compacted.dispose();
  }
  function bindIfComplete() {
    if (status !== 'loading' || loaded.filter(Boolean).length !== urls.length) return;
    // All exact-dimension maps are present. No incomplete or late pair
    // replaces the fallback, and both materials update in the same microtask.
    for (const [m, i] of [[fresh, 0], [compacted, 3]] as const) {
      m.color.setHex(0xffffff);
      m.map = loaded[i]; m.normalMap = loaded[i + 1]; m.roughnessMap = loaded[i + 2];
      m.needsUpdate = true;
    }
    status = 'ready'; clear(); settle(true);
  }
  function take(t: THREE.Texture, i: number) {
    if (!t?.isTexture) { fail(); return; }
    if (status !== 'loading') { release(t); return; }
    if (owned.has(t)) { fail(); return; }
    owned.add(t);
    const image = t.image as { width?: number; height?: number } | undefined;
    if (image?.width !== size || image?.height !== size) { fail(); return; }
    t.colorSpace = i % 3 === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 1);
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    const max = options.renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;
    t.anisotropy = Math.max(1, Math.min(quality === 'high' ? 4 : 2, max));
    t.needsUpdate = true;
    loaded[i] = t; bindIfComplete();
  }
  const timeoutValue = typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) ? options.timeoutMs : 12000;
  const timeout = Math.max(100, Math.min(15000, timeoutValue));
  // Fail closed when even the mobile pair exceeds the explicit host budget
  // or GPU texture dimension. Fallback is loading/error only, not a
  // completed photorealistic snow scene. Host should gate Play on ready.
  if ((options.maxTextureBytes !== undefined &&
       (!Number.isFinite(options.maxTextureBytes) || options.maxTextureBytes < SNOW_TEXTURE_BYTES[quality])) ||
      (options.renderer && options.renderer.capabilities.maxTextureSize < size)) {
    fail();
  } else {
    timer = setTimeout(fail, timeout);
    for (let i = 0; i < urls.length; i++) {
      // A sync loader throw, network/decode failure, timeout or scene exit
      // resolves readiness false and releases all subsequent late textures.
      Promise.resolve().then(() => status === 'loading' ? loader(urls[i]) : undefined)
        .then(t => { if (t) take(t, i); else if (status === 'loading') fail(); }, fail).catch(fail);
    }
  }
  return { fresh, compacted, ready, dispose, quality, textureBudgetBytes: SNOW_TEXTURE_BYTES[quality], status: () => status };
}

