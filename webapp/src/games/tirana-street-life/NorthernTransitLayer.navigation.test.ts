import * as T from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { NorthernTransitLayer } from './NorthernTransitLayer';
import { LINE_RELATIONS, TRANSIT_SITES } from './transitSites';
import { STREET_LIFE } from './registry.mjs';
import { ARTERIAL_FRONTAGES } from './arterialFrontageData.mjs';
import { arterialFrontageModel } from './arterialFrontageModel.mjs';
import { districtFrontageStyle } from './streetModels.mjs';

function canvas() {
  const text = vi.fn();
  const f = () => {};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    save:f,restore:f,translate:f,scale:f,fillRect:f,beginPath:f,arc:f,fill:f,fillText:text
  } as unknown as CanvasRenderingContext2D);
  return text;
}
afterEach(() => vi.restoreAllMocks());

test('new sites preserve distinct OSM identities, eligible stand points and signed routes', () => {
  const ids = new Set(STREET_LIFE.stops.map(s=>Number(s.id.split('/')[1])));
  ids.add(6847572247);
  for (const [id,x,z,yaw,kind,name,refs,,mx,mz,height] of TRANSIT_SITES) {
    expect(ids.has(id)).toBe(false);
    ids.add(id);
    expect([x,z,yaw].every(Number.isFinite)).toBe(true);
    expect([.08,.23]).toContain(height);
    const shift = Math.hypot(x-mx,z-mz);
    if (kind==='rack') {
      expect(shift).toBe(0);
      expect(Number(refs)).toBeGreaterThanOrEqual(2);
    } else {
      expect(name.trim()).toBeTruthy();
      expect(shift).toBeLessThan(3.301);
      expect(Math.abs((x-mx)*Math.cos(yaw)-(z-mz)*Math.sin(yaw))).toBeLessThan(.001);
      for (const ref of String(refs).split(' ').filter(Boolean)) expect(LINE_RELATIONS[ref].length).toBeGreaterThan(0);
    }
  }
});

test('station, Medreseja and Zogu I show actual stop names with line chips, no refresh for a still view', () => {
  const text = canvas(), layer = new NorthernTransitLayer();
  let time = 0;
  for (const [id,name,line] of [[5304542704,'Stacioni i Trenit','L16B'],[5295467532,'Medreseja','L15A'],[5297403660,'Materniteti','L8C']] as const) {
    const [,x,z,yaw] = TRANSIT_SITES.find(r=>r[0]===id)!;
    text.mockClear();
    layer.update(time++,{x,z},true);
    const words = text.mock.calls.map(c=>c[0]);
    expect(words).toContain(name); expect(words).toContain(line);
    const panes = layer.group.getObjectByName('Shelter glazing') as T.InstancedMesh;
    expect(panes.count).toBeGreaterThanOrEqual(4);
    // In the station frame the printed face must clear the roof and
    // backing. Looking at the stop from the road must reveal the name.
    const frame = new T.Matrix4().makeRotationY(yaw).setPosition(x,0,z).invert();
    const matrix = new T.Matrix4();
    const faces = layer.group.getObjectByName('Mapped stops and line references') as T.InstancedMesh;
    const body = layer.group.getObjectByName('Frames, seats and posts') as T.InstancedMesh;
    faces.getMatrixAt(0,matrix);
    const printZ = matrix.premultiply(frame).elements[14];
    for (let i=0;i<body.count;i++) {
      body.getMatrixAt(i,matrix);
      const e = matrix.premultiply(frame).elements;
      if (Math.abs(e[12]) < 1.8 && Math.abs(e[14]) < 1 && e[13]>2)
        expect(printZ).toBeGreaterThan(e[14]+Math.abs(e[10])*.5);
    }
    text.mockClear();
    layer.update(time++,{x,z},true);
    expect(text).not.toHaveBeenCalled();
  }
  layer.dispose();
});

test('actual sites stay within five draws and fixed batch allocations, including battery mode and retirement', () => {
  canvas();
  const layer = new NorthernTransitLayer();
  expect(layer.group.children).toContain(layer.taxis.group);
  const meshes = layer.group.children.filter(m=>m instanceof T.InstancedMesh);
  expect(meshes).toHaveLength(5);
  const maxima = [0,0,0,0,0];
  let seconds=0;
  for(const battery of [false,true]) for(const [,x,z] of TRANSIT_SITES) {
    layer.update(seconds++,{x,z},battery);
    meshes.forEach((m,i)=>{
      expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
      maxima[i]=Math.max(maxima[i],m.count);
    });
  }
  expect(maxima.every(n=>n>0)).toBe(true);
  const spy=vi.fn();
  for(const m of meshes)m.geometry.addEventListener('dispose',spy);
  const texture=(meshes[4].material as T.MeshStandardMaterial).map!;
  const disposed=vi.fn();texture.addEventListener('dispose',disposed);
  layer.retire(); expect(layer.group.visible).toBe(false);
  layer.dispose(); expect(spy).toHaveBeenCalledTimes(5);expect(disposed).toHaveBeenCalledOnce();
  expect(layer.group.children).toHaveLength(0);
  const excluded=new NorthernTransitLayer(()=>true);
  excluded.update(0,{x:-147,z:-943});
  expect(excluded.group.children.every(m=>!m.visible)).toBe(true);
  excluded.dispose();
});

test('Dibrës trim preserves glass order, inset depth and the primary 24-part budget',()=>{
  const sites=ARTERIAL_FRONTAGES.filter(s=>s.street==='Rruga e Dibrës');
  expect(sites.length).toBeGreaterThan(5);
  for(const site of sites){
    expect(districtFrontageStyle(site)).toBe('dibra');
    const m=arterialFrontageModel(site);
    expect(m.parts.length).toBeLessThanOrEqual(24);
    expect(m.parts.filter(p=>p.shopGlass).map(p=>Math.sign(p.p[0]))).toEqual([-1,1,0]);
    expect(m.trim?.every(p=>p.p[2]+p.s[2]/2<.17)).toBe(true);
  }
});
