import {finish} from './TransitFinish';
import * as T from 'three';
import {groundHeight} from "../tirana-east/terrainCore.mjs";
import { afterEach, expect, test, vi } from 'vitest';
import { diagramLinks, diagramMarkers, drawCentralLines } from './transitDiagram';
import { DIAGRAM_LINES, DIAGRAM_PLATFORM_SETS, DIAGRAM_STOPS } from './transitDiagramData';
import { NorthernTransitLayer, TRANSIT_INK } from './NorthernTransitLayer';
import { ACCESSIBLE_PLATFORMS, DESTINATIONS, ONWARD, PLATFORMS, STOP_NAMES, CENTRAL_LINES } from './transitBoards.mjs';
import { LINE_RELATIONS, TRANSIT_SITES } from './transitSites';
import { STREET_LIFE } from './registry.mjs';
import { ARTERIAL_FRONTAGES } from './arterialFrontageData.mjs';
import { arterialFrontageModel } from './arterialFrontageModel.mjs';
import { buildStreetModel, districtFrontageStyle } from './streetModels.mjs';

function canvas() {
  const text = vi.fn();
  const f = () => {};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    save:f,restore:f,translate:f,scale:f,fillRect:f,beginPath:f,arc:f,fill:f,moveTo:f,lineTo:f,stroke:f,clip:f,rect:f,fillText:text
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
  const seats=new Set<number>();
  let seconds=0;
  for(const battery of [false,true]) for(const [,x,z] of TRANSIT_SITES) {
    layer.update(seconds++,{x,z},battery);
    for(const seat of layer.seats)seats.add(seat.id);
    meshes.forEach((m,i)=>{
      expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
      maxima[i]=Math.max(maxima[i],m.count);
    });
  }
  expect(seats).toEqual(new Set(TRANSIT_SITES.filter(row=>row[4]==='shelter'&&row[7]).map(row=>row[0])));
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

test('accessibility pictograms use explicit platform tags, never names or partial access',()=>{
  expect([...ACCESSIBLE_PLATFORMS]).toEqual([4216274637,4316949917,4668094755,12053148491,12053257380]);
  expect(ACCESSIBLE_PLATFORMS.has(5304542704)).toBe(false); // Different Stacioni i Trenit.
  expect(ACCESSIBLE_PLATFORMS.has(9700369979)).toBe(false); // Limited.
});

test('crossing between the two Hoxha Tahsim shelters keeps their UVs and avoids an atlas upload',()=>{
  const text=canvas();
  const pair=[5291441149,5291859728].map(id=>TRANSIT_SITES.find(row=>row[0]===id)!);
  const layer=new NorthernTransitLayer((x,z)=>!pair.some(row=>row[1]===x&&row[2]===z));
  const batch=layer.group.getObjectByName('Mapped stops and line references') as
    T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const rect=batch.geometry.getAttribute('panelRect');
  const at=(i:number)=>({x:pair[i][1],z:pair[i][2]});
  layer.update(1,at(0));
  const texture=batch.material.map!, version=texture.version;
  const sideA=rect.getY(0), sideB=rect.getY(3);
  expect(sideA).not.toBe(sideB);
  expect(text.mock.calls.filter(([word])=>word==='L11').length).toBeGreaterThanOrEqual(2);
  text.mockClear();
  layer.update(2,at(1),true);
  expect(batch.count).toBe(6);
  expect(rect.getY(0)).toBe(sideB);
  expect(rect.getY(3)).toBe(sideA);
  expect(text).not.toHaveBeenCalled();
  expect(texture.version).toBe(version);
  layer.dispose();
});

test('direction cards remain specific to a single relation and the correct side of the street',()=>{
  expect(Object.keys(CENTRAL_LINES)).toHaveLength(40);
  expect(CENTRAL_LINES[6841232586]).toBe('L11');
  expect(CENTRAL_LINES[5291859724]).toBe('L11');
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
  expect(route(5291441149,'L11')).toBe('Porcelan');
  expect(route(5291859728,'L11')).toBe('Qendër');
  expect(route(5295814286,'L15A')).toBe('Kombinat');
  expect(route(5295814286,'L15B')).toBe('Kombinat');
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

test('diagram uses the boarding node, not a matching street name or the displaced shelter',()=>{
  expect(DIAGRAM_LINES).toHaveLength(45);
  expect(DIAGRAM_PLATFORM_SETS).toHaveLength(4);
  expect(Object.keys(DIAGRAM_STOPS)).toHaveLength(465);
  for(const [id,ref,stops] of [...DIAGRAM_LINES,...DIAGRAM_PLATFORM_SETS]){
    expect(LINE_RELATIONS[ref]).toContain(id);
    expect(stops.every(n=>DIAGRAM_STOPS[n]?.every(Number.isFinite))).toBe(true);
  }
  const shelter=(id:number)=>TRANSIT_SITES.find(s=>s[0]===id)!;
  const active=(id:number)=>new Set(diagramLinks(shelter(id)).filter(l=>l.serves).map(l=>l.relation));
  // Different L12A directions at two points named Poliklinika 9.
  expect(active(5295449527)).toContain(7842960);
  expect(active(5295449527)).not.toContain(9384264);
  expect(active(5295845235)).toContain(9384264);
  expect(active(5295845235)).not.toContain(7842960);
  // L11 relation members are not in travel order. Show only surveyed
  // boarding points, never claim a next stop or join them by an edge.
  expect(active(5291441149).size).toBe(0);
  expect(ONWARD[5291441149]).toBeUndefined();
  const markers=diagramMarkers(shelter(5291441149));
  expect(markers.length).toBeGreaterThan(1);
  expect(markers.every(m=>m.relation===7516807)).toBe(true);
  expect(diagramMarkers(shelter(5291859728)).some(m=>m.relation===7517386)).toBe(true);
  expect(active(3883760502)).toContain(7924404);
  const all=TRANSIT_SITES.filter(r=>r[4]==='shelter');
  expect(all).toHaveLength(58);
  let marked=0;
  for(const row of all){
    const links=diagramLinks(row);
    expect(links.length).toBeGreaterThan(0);
    expect(links.every(l=>Math.hypot(l.x2-l.x1,l.y2-l.y1)<=96.0001)).toBe(true);
    const active=links.filter(l=>l.serves);
    if(active.length){
      marked++;
      expect(active.some(l=>l.x1===96&&l.y1===65||l.x2===96&&l.y2===65)).toBe(true);
    }
  }
  expect(marked).toBe(50);
  const markerOnly=all.filter(row=>!active(row[0]).size);
  expect(markerOnly).toHaveLength(8);
  for(const row of markerOnly)expect(diagramMarkers(row).some(m=>m.x===96&&m.y===65)).toBe(true);
});

test('shelter maps share the existing print and UV slots through post swaps, night and disposal',()=>{
  const text=canvas();
  const rows=[5304542704,10906083591,11198605553].map(id=>TRANSIT_SITES.find(row=>row[0]===id)!);
  const layer=new NorthernTransitLayer((x,z)=>!rows.some(row=>row[1]===x&&row[2]===z));
  layer.setNightRetail();
  const batch=layer.group.getObjectByName('Mapped stops and line references') as
    T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const rect=batch.geometry.getAttribute('panelRect');
  for(const [i,row] of [...rows,rows[0]].entries()){
    const [id,x,z,,,name]=row;
    text.mockClear();layer.update(i+1,{x,z});
    const words=text.mock.calls.map(c=>c[0]);
    if(id===10906083591){
      expect(words).not.toContain('TIRANË   /   RRJETI URBAN');
      expect(batch.count).toBe(4);
    }else{
      expect(words).toContain('Këtu  ·  '+name);
      expect(batch.count).toBe(3);
      const face=TRANSIT_INK[id===5304542704?'shelter-card':'shelter-map'];
      expect(rect.getX(1)).toBeCloseTo((face[0]+2)/704);
      expect(rect.getZ(1)).toBeCloseTo((face[1]-4)/704);
      expect(rect.getX(1)).toBe(rect.getX(2));
    }
    expect(batch.material.emissiveMap).toBe(batch.material.map);
    const atlas = batch.material.map?.image as HTMLCanvasElement;
    expect(atlas.width).toBe(704);
    expect(atlas.height).toBe(2048);
    expect(batch.material.emissiveIntensity).toBe(.55);
  }
  const dispose=vi.spyOn(batch.material.map!,'dispose');
  layer.dispose();layer.dispose();
  expect(dispose).toHaveBeenCalledOnce();
});

test('central plates print all and only the assigned refs, including crowded interchange plates',()=>{
  const text=canvas(),ctx=document.createElement('canvas').getContext('2d')!;
  for(const stop of STREET_LIFE.stops){
    const model=buildStreetModel(stop,'stop');
    expect(model.parts.length).toBeLessThanOrEqual(70);
    expect(model.signs.length).toBeLessThanOrEqual(4);
    const refs=CENTRAL_LINES[+stop.id.slice(5)];
    if(!refs)continue;
    text.mockClear();
    drawCentralLines(ctx,0,0,refs,1.5);
    expect(text.mock.calls.map(c=>c[0])).toEqual(['LINJAT',...refs.split(' ')]);
    expect(text.mock.calls.every(c=>c[3]>0)).toBe(true);
  }
});

test('shelter headers carry simulated time across midnight without uploading the print again',()=>{
  const text=canvas(),layer=new NorthernTransitLayer();
  const [,x,z]=TRANSIT_SITES.find(r=>r[4]==='shelter')!;
  try{
    layer.setTime(23+59/60);
    layer.update(0,{x,z});
    const panels=layer.group.getObjectByName('Mapped stops and line references') as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const texture=panels.material.map!,revision=texture.version;
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    panels.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
    const {cityDigits,headerUV}=shader.uniforms;
    expect(cityDigits.value.toArray()).toEqual([91,79,109,111]);
    expect(headerUV.value).toBeCloseTo(panels.geometry.getAttribute('panelRect').getZ(0));
    for(const face of ['shelter-card','shelter-map','post-name','post-card'] as const)
      expect(headerUV.value).not.toBeCloseTo((TRANSIT_INK[face][1]-4)/704);
    text.mockClear();
    layer.setTime(24);
    layer.update(1,{x,z});
    expect(cityDigits.value.toArray()).toEqual([63,63,63,63]);
    layer.setTime(8.5);
    expect(cityDigits.value.toArray()).toEqual([63,127,79,63]);
    expect(panels.material.map).toBe(texture);
    expect(texture.version).toBe(revision);
    expect(text).not.toHaveBeenCalled();
  }finally{layer.dispose();}
});

test('one raised platform spans partial pavement at the pharmacy and at three road bends',()=>{
  canvas();
  const layer=new NorthernTransitLayer();
  for(const [time,id] of [2619377176,5295609242,5340962800,7798115485].entries()){
    const row=TRANSIT_SITES.find(r=>r[0]===id)!;
    const [,x,z]=row;
    expect(row[10]).toBe(.23);
    layer.update(time,{x,z},false);
    if(row[7]){
      const seat=layer.seats.find(s=>s.id===id)!;
      expect(seat.y-groundHeight(x,z)).toBeCloseTo(.23+.486);
    }
  }
  layer.dispose();
});

test('parked city bikes sit on streamed paving, retain tyre colour, and reuse one indexed draw',()=>{
  const [,x,z,yaw]=TRANSIT_SITES.find(r=>r[0]===6442424404)!;
  const y=groundHeight(x,z);
  const walk=new T.BufferGeometry();
  walk.setAttribute('position',new T.Float32BufferAttribute([
    x-3,y+.23,z-3, x+3,y+.23,z-3, x,y+.23,z+3
  ],3));
  walk.setAttribute('corridorMaterial',new T.Float32BufferAttribute([32,32,32],1));
  let visible=false;
  const layer=new NorthernTransitLayer((u,v)=>x!==u||z!==v,{raisedPavingAt:()=>visible?walk:undefined});
  const bikes=layer.group.getObjectByName('Parked city bicycles') as T.InstancedMesh;
  const anchors=layer.group.getObjectByName('Frames, seats and posts') as T.InstancedMesh;
  const tag=anchors.geometry.getAttribute('transitFinish');
  const material=bikes.material as T.MeshStandardMaterial;
  const retired=vi.fn();
  material.addEventListener('dispose',retired);
  (anchors.material as T.Material).addEventListener('dispose',retired);
  const geometry=bikes.geometry;
  expect(geometry.index!.count/3).toBeLessThan(5000);
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox!;
  expect(bounds.min.y).toBeCloseTo(0,4);
  expect(bounds.max.y).toBeGreaterThan(1);
  const paint=geometry.getAttribute('enamel');
  expect(new Set(paint.array)).toEqual(new Set([0,1]));
  expect(paint.count).toBe(geometry.getAttribute('position').count);
  layer.update(0,{x,z});
  expect(bikes.count).toBe(2);
  expect(tag.getX(0)).toBe(2);
  const m=new T.Matrix4();
  bikes.getMatrixAt(0,m);
  expect(m.elements[13]).toBeCloseTo(y+.088,4);
  visible=true;
  layer.update(.25,{x,z});
  const frame=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z).invert();
  const footprints=[];
  for(let i=0;i<bikes.count;i++){
    bikes.getMatrixAt(i,m);m.premultiply(frame);
    expect(m.elements[13]).toBeCloseTo(.238,4);
    const box=bounds.clone().applyMatrix4(m);
    for(const corner of [box.min,box.max])expect(Math.hypot(corner.x,corner.z)).toBeLessThan(1.34);
    footprints.push(box);
  }
  expect(footprints[0].intersectsBox(footprints[1])).toBe(false);
  // A change of quality or a camera cut inside the 200 ms budget must not
  // leave the previous set of bikes on screen.
  layer.update(.26,{x,z},true);
  expect(bikes.count).toBe(1);
  layer.update(.27,{x:x+41,z},true);
  expect(bikes.visible).toBe(false);
  expect(anchors.visible).toBe(true);
  layer.update(.28,{x:x+140,z},true);
  expect(anchors.visible).toBe(false);
  layer.dispose();layer.dispose();walk.dispose();
  expect(retired).toHaveBeenCalledTimes(2);
});

test('only platform beds and seat slats opt into central stop finishes',()=>{
  const stop=STREET_LIFE.stops.find(s=>s.shelter&&s.bench)!;
  const parts=buildStreetModel(stop,'stop').parts;
  expect(parts.filter(p=>p.transitFinish==='deck')).toHaveLength(1);
  expect(parts.filter(p=>p.transitFinish==='slat')).toHaveLength(7);
  expect(parts.every(p=>!p.transitFinish||p.shape==='box')).toBe(true);
  const plain=buildStreetModel({...stop,shelter:false,bench:false},'stop');
  expect(plain.parts.some(p=>p.transitFinish)).toBe(false);
});

test('only mapped illuminated shelters use the two existing diffusers in the street-light batch',()=>{
  canvas();
  const transit=new NorthernTransitLayer();
  const boxes=transit.group.getObjectByName('Frames, seats and posts') as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const tags=boxes.geometry.getAttribute('transitFinish');
  const matrix=new T.Matrix4();
  let tick=0,lit=0;
  try{
    for(const [id,x,z,,kind] of TRANSIT_SITES){
      if(kind!=='shelter')continue;
      transit.update(tick++,{x,z});
      let count=0;
      for(let i=0;i<boxes.count;i++){
        if(tags.getX(i)!==finish.lamp)continue;
        boxes.getMatrixAt(i,matrix);
        if(Math.hypot(matrix.elements[12]-x,matrix.elements[14]-z)>1)continue;
        expect(matrix.elements[5]).toBeCloseTo(.028);
        count++;
      }
      expect(count).toBe(PLATFORMS[id]?.[1]?2:0);
      if(count)lit++;
    }
    expect(lit).toBe(52);
    expect(boxes.material.userData.environmentLight).toBe('street');
    expect(boxes.material.emissiveIntensity).toBe(0);
    transit.setNightRetail();
    expect(boxes.material.emissiveIntensity).toBeGreaterThan(0);
    const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
    boxes.material.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance *= step(5.5,vFinish)');
    expect(transit.group.children.some(part=>part instanceof T.Light)).toBe(false);
  }finally{transit.dispose();}
});
