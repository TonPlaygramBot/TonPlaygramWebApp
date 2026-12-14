// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RacePresentation } from './RacePresentation';
import { loadRacingKartScene, raceRigLoads } from './loadRacingKartAsset';
import { KARTS } from './vehicleCatalog.mjs';
import { cityAssetBytes } from '../tiranastreets/cityAssetBytes.mjs';

describe('race draw budget', () => {
  it.each([[360,800],[390,844],[430,932]])('responds to sustained pressure and restores clarity at %ix%i', (w,h) => {
    const display = new RacePresentation();
    expect(display.resize(w,h,3,'auto')).toBe(1.5);
    for (let i=0; i<4; i++) display.sample(24);
    expect(display.ratio).toBe(1);
    expect(display.battery).toBe(true);
    display.sample(60);
    display.sample(60);
    display.sample(50);
    expect(display.battery).toBe(true);
    for (let i=0; i<30; i++) display.sample(60);
    expect(display.battery).toBe(false);
    expect(display.ratio).toBeGreaterThan(1.9);
    expect(w*h*display.ratio**2).toBeLessThanOrEqual(1_600_001);
    expect(display.resize(w,h,3,'high')).toBe(2.5);
    expect(display.sample(15)).toBe(2.5);
    expect(display.resize(w,h,3,'performance')).toBe(1);
    expect(display.battery).toBe(true);
  });

  it('draws a loading preview once until resize or model change and always resumes live rendering', () => {
    const display = new RacePresentation();
    expect(display.paint(0,false,true,true)).toBe(true);
    expect(display.paint(5000,false,true,true)).toBe(false);
    display.resize(390,844,2,'auto');
    expect(display.paint(5001,false,true,true)).toBe(true);
    expect(display.paint(5100,false,true,true)).toBe(false);
    expect(display.paint(5101,false,false,false)).toBe(true);
    display.resetWindow();
    expect(display.paint(5102,false,true,true)).toBe(true);
  });

  it('throttles only idle draws and resets immediately on presentation changes', () => {
    const frames = (rest: boolean,pan=false) => {
      const display = new RacePresentation();
      let count=0;
      for (let n=0;n<120;n++) if (display.paint(n*1000/60,rest,pan)) count++;
      display.resetWindow();
      expect(display.paint(2000,rest,pan)).toBe(true);
      return count;
    };
    expect(frames(false)).toBe(120);
    expect(frames(false,true)).toBe(60);
    expect(frames(true)).toBe(15);
  });
});

it('loads one selected close GLB plus race rigs, reuses authored meshes and aborts before another download', async () => {
  const urls: string[] = [];
  const loader = new GLTFLoader(), controller = new AbortController();
  const { signal } = controller;
  vi.stubGlobal('fetch', async (url: string) => {
    const path=url.split('?')[0];
    urls.push(path);
    return new Response(readFileSync(new URL('../../../public'+path,import.meta.url)));
  });
  try {
    const [selected,...race] = await Promise.all([
      loadRacingKartScene(loader,'oobi',false,true,signal),
      ...raceRigLoads(loader,KARTS.map(k => k.id),signal)
    ]);
    expect(selected.scene.getObjectByName('steering_wheel')).toBeDefined();
    expect(race).toHaveLength(KARTS.length);
    for (const rig of race) expect(rig.scene.getObjectByName('wheel_fl')).toBeDefined();
    expect(urls.filter(url => !url.endsWith('-lod.glb'))).toEqual(['/assets/kart-royale/karts/oobi.glb']);
    controller.abort();
    await expect(loadRacingKartScene(loader,'apex',false,true,signal)).rejects.toMatchObject({ name:'AbortError' });
    expect(urls.some(url=>url.endsWith('/apex.glb'))).toBe(false);
  } finally {
    cityAssetBytes.clear();
    vi.unstubAllGlobals();
  }
},20000);

it('promotes the selected chassis over queued LODs and recovers a missing race rig with the same full model', async () => {
  const loader = new GLTFLoader(), { signal } = new AbortController();
  const requested: string[] = [];
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release=resolve; });
  const bytes = (path: string) => new Response(readFileSync(new URL('../../../public'+path,import.meta.url)));
  vi.stubGlobal('fetch', async (url: string) => {
    const path=url.split('?')[0];
    requested.push(path);
    if (path.startsWith('blocked-')) {
      await blocked;
      return bytes('/assets/kart-royale/karts/apex-lod.glb');
    }
    if (path.endsWith('oobi-lod.glb')) return new Response(null,{ status:404 });
    return bytes(path);
  });
  try {
    const lanes = [0,1,2].map(i => cityAssetBytes.load('blocked-'+i));
    const [reserve] = raceRigLoads(loader,['oobi'],signal);
    const selected = loadRacingKartScene(loader,'apex',false,true,signal);
    release();
    const [rig] = await Promise.all([reserve, selected, ...lanes]);
    expect(requested.slice(3).map(url=>url.split('/').at(-1)))
      .toEqual(['apex.glb','oobi-lod.glb','oobi.glb']);
    expect(rig.scene.getObjectByName('steering_wheel')).toBeDefined();
  } finally {
    release();
    cityAssetBytes.clear();
    vi.unstubAllGlobals();
  }
});
