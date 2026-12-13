import * as T from 'three';
import {groundHeight} from "../tirana-east/terrainCore.mjs";
import { afterEach, expect, test, vi } from 'vitest';
import { NorthernTransitLayer } from './NorthernTransitLayer';
import { DESTINATIONS, ONWARD, PLATFORMS, STOP_NAMES, CENTRAL_LINES } from './transitBoards.mjs';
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

test('direction cards remain specific to a single relation and the correct side of the street',()=>{
  expect(Object.keys(CENTRAL_LINES)).toHaveLength(38);
  for(const id of Object.keys(CENTRAL_LINES)){
    expect(STREET_LIFE.stops.some(p=>p.id==='node/'+id)).toBe(true);
    for(const ref of CENTRAL_LINES[+id]!.split(' '))expect(LINE_RELATIONS[ref]).toBeTruthy();
  }
  for(const [id,,,,kind,,lines] of TRANSIT_SITES){
    const routes=PLATFORMS[id]?.[0]??[];
    expect(routes.length).toBeLessThanOrEqual(8);
    for(const rid of routes){
      const [line,to]=DESTINATIONS[rid];
      expect(kind).not.toBe('rack');
      expect(String(lines).split(' ')).toContain(line);
      expect(LINE_RELATIONS[line]).toContain(rid);
      expect(to.trim()).toBeTruthy();
    }
    if(ONWARD[id]){
      expect(routes).toHaveLength(1);
      expect(ONWARD[id]!.length).toBeLessThanOrEqual(3);
      for(const n of ONWARD[id]!)expect(STOP_NAMES[n]).toBeTruthy();
    }
  }
  const route=(id:number,line:string)=>PLATFORMS[id]![0].map(rid=>DESTINATIONS[rid]).find(([ref])=>ref===line)?.[1];
  expect(route(5295449527,'L12A')).toBe('Uzina Dinamo');
  expect(route(5295845235,'L12A')).toBe('Karburanti (Vaqarr)');
  expect(ONWARD[4483045893]).toEqual([4483045891,4483045892,3828722599]);
});

test('one fascia atlas serves two-sided posts and separate shelter cards within the checked footprints',()=>{
  const text=canvas();
  for(const id of [5295449527,5295814286,10906083591,4483045893]){
    const [,x,z,yaw,kind]=TRANSIT_SITES.find(row=>row[0]===id)!;
    const visible=(u:number,v:number)=>u===x&&v===z;
    const layer=new NorthernTransitLayer((u,v)=>!visible(u,v));
    text.mockClear();
    layer.update(1,{x,z});
    const printed=text.mock.calls.map(c=>c[0]);
    expect(printed).toContain('DREJTIMI');
    expect(printed).toContain(id===5295449527?'Kinostudio':id===5295814286?'Yrshek':id===10906083591?'Vorë':'Inxhinieria');
    const batch=layer.group.getObjectByName('Mapped stops and line references') as T.InstancedMesh;
    expect(batch.count).toBe(kind==='post'?4:3);
    const uv=batch.geometry.getAttribute('panelRect');
    for(let i=0;i<batch.count;i++){
      expect(uv.getX(i)+uv.getZ(i)).toBeLessThan(1);
      expect(uv.getY(i)+uv.getW(i)).toBeLessThan(1);
    }
    const inverse=new T.Matrix4().makeRotationY(yaw).setPosition(x,0,z).invert();
    for(const mesh of layer.group.children.filter(m=>m instanceof T.InstancedMesh)){
      mesh.geometry.computeBoundingBox();
      const pose=new T.Matrix4();
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,pose);
        const b=mesh.geometry.boundingBox!.clone().applyMatrix4(pose.premultiply(inverse));
        expect(Math.max(-b.min.x,b.max.x)).toBeLessThan(kind==='post'?.64:1.79);
        expect(Math.max(-b.min.z,b.max.z)).toBeLessThan(kind==='post'?.13:.77);
      }
    }
    const frame=layer.group.getObjectByName('Frames, seats and posts') as T.InstancedMesh;
    expect(frame.castShadow).toBe(true);
    layer.update(2,{x,z},true);expect(frame.castShadow).toBe(false);
    layer.dispose();
  }
});

test('shelter seats on verges have a plinth below their feet at the local pavement height',()=>{
  canvas();
  for(const target of [.08,.23]){
    const row=TRANSIT_SITES.find(r=>r[4]==='shelter'&&r[10]===target)!;
    const [,x,z,yaw]=row;
    const layer=new NorthernTransitLayer((u,v)=>u!==x||v!==z);
    const frame=layer.group.getObjectByName('Frames, seats and posts') as T.InstancedMesh;
    for(const [tick,offset] of [0,66].entries()){
      layer.update(tick+1,{x:x+offset,z},true);
      const inverse=new T.Matrix4().makeRotationY(yaw).setPosition(x,groundHeight(x,z),z).invert();
      const pose=new T.Matrix4();
      frame.getMatrixAt(0,pose);
      const m=pose.premultiply(inverse).elements;
      expect(m[13]-m[5]/2).toBeLessThan(0);
      expect(m[13]+m[5]/2).toBeCloseTo(target+.012,4);
      expect(m[0]/2).toBeGreaterThan(1.64+.155/2);
      expect(m[10]/2).toBeGreaterThan(.66+.155/2);
      expect(Math.hypot(m[0],m[10])*.5).toBeLessThan(1.96);
    }
    layer.dispose();
  }
});
