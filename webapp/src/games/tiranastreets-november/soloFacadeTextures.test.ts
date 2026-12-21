import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { loadSoloFacadeTextures } from './soloFacadeTextures';

describe('solo city photographic shell materials', () => {
  it('assigns four shared sRGB image textures without replacing tints or geometry', async () => {
    const materials = Array.from({length:8}, () => new THREE.MeshStandardMaterial({color:0xe1d2b7}));
    const worldTextures = new Set<THREE.Texture>();
    const load = vi.fn(async (_url: string) => new THREE.Texture());
    await loadSoloFacadeTextures({ materials, worldTextures, maxAnisotropy:12, isDisposed:() => false, load });
    expect(load).toHaveBeenCalledTimes(4);
    expect(load.mock.calls.every(([url]) => url.startsWith('/assets/tirana-streets/environment/solo-'))).toBe(true);
    expect(worldTextures.size).toBe(4);
    expect(materials[0].map).toBe(materials[5].map);
    expect(materials[1].map).not.toBe(materials[0].map);
    expect(materials[0].map?.repeat.toArray()).toEqual([1.25,1.25]);
    expect(materials[4].map).not.toBe(materials[1].map);
    expect(materials[4].map?.wrapS).toBe(THREE.MirroredRepeatWrapping);
    expect(materials[4].map?.repeat.toArray()).toEqual([5 / .82, 5 / 1.75]);
    expect(materials[3].map?.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(materials[3].map?.anisotropy).toBe(4);
    expect(materials.every(m => m.color.getHex() === 0xe1d2b7)).toBe(true);
  });

  it('preserves the existing fallback for a failed family and does not dispose referenced fallback clones', async () => {
    const keep = new THREE.Texture(), replace = new THREE.Texture(), external = new THREE.Texture();
    const keepDispose = vi.spyOn(keep,'dispose'), replaceDispose = vi.spyOn(replace,'dispose'), externalDispose = vi.spyOn(external,'dispose');
    const materials = Array.from({length:8}, () => new THREE.MeshStandardMaterial());
    materials[0].map=materials[2].map=keep;
    materials[1].map=materials[4].map=replace;
    materials[1].normalMap=external;
    const worldTextures = new Set([keep,replace]);
    await loadSoloFacadeTextures({ materials, worldTextures, maxAnisotropy:1, isDisposed:() => false,
      load: async (url) => { if (url.endsWith('.webp')) throw new Error('image unavailable'); return new THREE.Texture(); } });
    expect(materials[0].map).toBe(keep);
    expect(materials[4].map).toBe(replace);
    expect(keepDispose).not.toHaveBeenCalled();
    expect(replaceDispose).not.toHaveBeenCalled();
    expect(externalDispose).not.toHaveBeenCalled();
    expect(materials[1].normalMap).toBe(null);
  });

  it('disposes a delayed texture if the player leaves before it arrives', async () => {
    const materials = Array.from({length:8}, () => new THREE.MeshStandardMaterial());
    const worldTextures = new Set<THREE.Texture>();
    const pending = Array.from({length:4}, () => {
      let finish: (t: THREE.Texture) => void = () => {};
      const p = new Promise<THREE.Texture>(r => { finish = r; });
      return { p, finish };
    });
    let disposed=false,i=0;
    const run=loadSoloFacadeTextures({materials,worldTextures,maxAnisotropy:2,isDisposed:()=>disposed,load:()=>pending[i++].p});
    disposed=true;
    const late = pending.map(p => { const t=new THREE.Texture(),dispose=vi.spyOn(t,'dispose');p.finish(t);return dispose; });
    await run;
    expect(late.every(fn=>fn.mock.calls.length===1)).toBe(true);
    expect(worldTextures.size).toBe(0);
    expect(materials.every(m=>m.map===null)).toBe(true);
  });
});

describe('startup facade presentation barrier', () => {
  it('starts early but never applies a partial palette or overwrites the core GLB setup', async () => {
    const materials = Array.from({length:8}, () => new THREE.MeshStandardMaterial());
    const worldTextures = new Set<THREE.Texture>();
    let allow!: (b: boolean) => void;
    const applyAfter = new Promise<boolean>(resolve => { allow=resolve; });
    const pending = Array.from({length:4}, () => {
      let finish!: (t: THREE.Texture) => void;
      const p = new Promise<THREE.Texture>(r => { finish=r; });
      return { p, finish };
    });
    let i=0;
    const run=loadSoloFacadeTextures({materials,worldTextures,maxAnisotropy:2,isDisposed:()=>false,applyAfter,load:()=>pending[i++].p});
    assertLoadedEarly();
    pending[0].finish(new THREE.Texture());
    await Promise.resolve();
    expect(materials.every(m=>m.map===null)).toBe(true);
    const fallback=new THREE.Texture();
    materials.forEach(m=>m.map=fallback);
    allow(true);
    await Promise.resolve();
    expect(materials.every(m=>m.map===fallback)).toBe(true);
    pending.slice(1).forEach(next=>next.finish(new THREE.Texture()));
    await run;
    expect(materials.every(m=>m.map!==fallback)).toBe(true);
    expect(worldTextures.size).toBe(4);
    function assertLoadedEarly(){expect(i).toBe(4);}
  });

  it('keeps the 2200 ms opening budget, then applies one already-requested family if it decodes during grace', async () => {
    vi.useFakeTimers();
    try {
      const materials = Array.from({length:8}, () => new THREE.MeshStandardMaterial());
      const worldTextures = new Set<THREE.Texture>();
      let late!: (t: THREE.Texture) => void;
      const waiting=new Promise<THREE.Texture>(resolve=>{late=resolve;});
      const lateImage=new THREE.Texture(), disposed=vi.spyOn(lateImage,'dispose');
      const run=loadSoloFacadeTextures({materials,worldTextures,maxAnisotropy:2,isDisposed:()=>false,
        load:url=>url.endsWith('light-stucco.jpg')?waiting:Promise.resolve(new THREE.Texture())});
      await vi.advanceTimersByTimeAsync(2200);
      await run;
      expect(worldTextures.size).toBe(3);
      expect(materials[3].map).toBeNull();
      late(lateImage); await vi.advanceTimersByTimeAsync(0);
      expect(disposed).not.toHaveBeenCalled();
      expect(worldTextures.size).toBe(4);
      expect(materials[3].map).toBe(lateImage);
      expect(materials[7].map).toBe(lateImage);
      expect(vi.getTimerCount()).toBe(0);
    } finally {vi.useRealTimers();}
  });
});

function loadDeferred() {
  let resolve!: (value: THREE.Texture) => void, reject!: (reason: Error) => void;
  const promise = new Promise<THREE.Texture>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
function harness() {
  return { materials: Array.from({length:8}, () => new THREE.MeshStandardMaterial()),
    worldTextures: new Set<THREE.Texture>(), maxAnisotropy:2, isDisposed:()=>false };
}
describe('bounded facade recovery lifecycle', () => {
  it('commits once at the grace limit if a different family never responds, and disposes responses past that limit', async () => {
    vi.useFakeTimers();
    try {
      const h=harness(), slow=loadDeferred(), slower=loadDeferred(), texture=new THREE.Texture();
      const discard=new THREE.Texture(), dispose=vi.spyOn(discard,'dispose');
      let idx=0;
      const load=vi.fn(async () => (++idx===3?slow.promise:idx===4?slower.promise:new THREE.Texture()));
      const opening=loadSoloFacadeTextures({...h,load,budgetMs:200,lateBudgetMs:450});
      await vi.advanceTimersByTimeAsync(200);await opening;
      slow.resolve(texture);await vi.advanceTimersByTimeAsync(399);
      expect(h.materials[3].map).toBeNull();
      expect(h.worldTextures.size).toBe(2);
      await vi.advanceTimersByTimeAsync(51);
      expect(h.materials[3].map).toBe(texture);
      expect(h.worldTextures.size).toBe(3);
      expect(h.materials[4].map).toBeNull();
      slower.resolve(discard);await vi.advanceTimersByTimeAsync(0);
      expect(dispose).toHaveBeenCalledOnce();
      expect(h.materials[4].map).toBeNull();
      expect(load).toHaveBeenCalledTimes(4);
      expect(vi.getTimerCount()).toBe(0);
    } finally {vi.useRealTimers();}
  });

  it('uses a decoded grace result in the opening commit if the original GLB approval is still pending', async () => {
    vi.useFakeTimers();
    try {
      const h=harness(), late=loadDeferred();
      let approve!: (ok: boolean) => void;
      const applyAfter=new Promise<boolean>(resolve=>{approve=resolve;});
      const texture=new THREE.Texture();
      const opening=loadSoloFacadeTextures({...h, applyAfter,budgetMs:200,
        load:url=>url.endsWith('light-stucco.jpg')?late.promise:Promise.resolve(new THREE.Texture())});
      await vi.advanceTimersByTimeAsync(201);
      late.resolve(texture);
      await vi.advanceTimersByTimeAsync(0);
      expect(h.materials.every(m=>m.map===null)).toBe(true);
      approve(true);
      await opening;
      expect(h.materials[3].map).toBe(texture);
      expect(h.worldTextures.size).toBe(4);
      expect(vi.getTimerCount()).toBe(0);
    } finally {vi.useRealTimers();}
  });

  it('does not retry an HTTP or decode failure or mix unrelated normal and roughness maps into recovered success', async () => {
    vi.useFakeTimers();
    try {
      const h=harness(), slow=loadDeferred(), bad=loadDeferred(), texture=new THREE.Texture();
      const fallback=new THREE.Texture(), unrelated=new THREE.Texture();
      h.materials[3].map=fallback;h.materials[3].normalMap=unrelated;h.materials[3].roughnessMap=unrelated;
      h.materials[4].map=fallback;h.worldTextures.add(fallback);
      let idx=0;
      const load=vi.fn(async () => (++idx===3?slow.promise:idx===4?bad.promise:new THREE.Texture()));
      const opening=loadSoloFacadeTextures({...h,load,budgetMs:200});
      await vi.advanceTimersByTimeAsync(200);await opening;
      slow.resolve(texture);bad.reject(new Error('bad decode or HTTP 404'));
      await vi.advanceTimersByTimeAsync(0);
      expect(h.materials[3].map).toBe(texture);
      expect(h.materials[3].normalMap).toBeNull();
      expect(h.materials[3].roughnessMap).toBeNull();
      expect(h.materials[4].map).toBe(fallback);
      expect(h.worldTextures.has(fallback)).toBe(true);
      expect(load).toHaveBeenCalledTimes(4);
    } finally {vi.useRealTimers();}
  });

  it('aborts during grace, disposes a staged success immediately, clears timers and ignores future results', async () => {
    vi.useFakeTimers();
    try {
      const h=harness(), ctrl=new AbortController(), slow=loadDeferred(), slower=loadDeferred();
      const staged=new THREE.Texture(), future=new THREE.Texture();
      const stagedDispose=vi.spyOn(staged,'dispose'), futureDispose=vi.spyOn(future,'dispose');
      let idx=0;
      const opening=loadSoloFacadeTextures({...h,signal:ctrl.signal,budgetMs:200,
        load:async () => (++idx===3?slow.promise:idx===4?slower.promise:new THREE.Texture())});
      await vi.advanceTimersByTimeAsync(200);await opening;
      slow.resolve(staged);await vi.advanceTimersByTimeAsync(0);
      ctrl.abort();
      expect(stagedDispose).toHaveBeenCalledOnce();
      expect(h.materials[3].map).toBeNull();
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.getTimerCount()).toBe(0);
      slower.resolve(future);await vi.advanceTimersByTimeAsync(0);
      expect(futureDispose).toHaveBeenCalledOnce();
      expect(h.materials[4].map).toBeNull();
      expect(h.worldTextures.size).toBe(2); // render owner still owns the opening map disposal
    } finally {vi.useRealTimers();}
  });

  it('cancels the existing first apply gate without waiting for GLB approval if the scene is closed', async () => {
    vi.useFakeTimers();
    try {
      const h=harness(), ctrl=new AbortController(), pending=loadDeferred();
      const staged=new THREE.Texture(), dispose=vi.spyOn(staged,'dispose');
      let idx=0;
      const opening=loadSoloFacadeTextures({...h,signal:ctrl.signal,applyAfter:new Promise(()=>{}),budgetMs:200,
        load:async()=>++idx===1?staged:pending.promise});
      await vi.advanceTimersByTimeAsync(0);
      ctrl.abort();await opening;
      expect(dispose).toHaveBeenCalledOnce();
      expect(h.materials.every(m=>m.map===null)).toBe(true);
      expect(h.worldTextures.size).toBe(0);
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {vi.useRealTimers();}
  });
});
