// @vitest-environment node
import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {CIVIC_EXTERIORS} from './CivicExteriorSites';
import {CivicExteriorLayer,civicFaces} from './CivicExteriorLayer';
import {buildingGround} from '../tirana-east/terrainCore.mjs';

// These fixtures use the school grid. Avoid constructing the complete city
// and aged apartment registry for a synthetic facade.
vi.mock('./housingRegistry.mjs',()=>({AGED_HOUSING_IDS:new Set()}));

function shell(id='443993963',h=12.8){
  return {id,h,neighbourhood:true,tags:{building:'school'},p:[[0,0],[23,0],[23,9],[0,9]]};
}

it('keeps the municipal and dedicated shells separate from the public palette',()=>{
  expect(CIVIC_EXTERIORS.has('1227869701')).toBe(false);
  expect(CIVIC_EXTERIORS.get('1005891654')).toBe('kindergarten');
  expect(CIVIC_EXTERIORS.get('443993963')).toBe('school');
  expect(CIVIC_EXTERIORS.get('405050965')).toBe('university');
  expect(CIVIC_EXTERIORS.size).toBe(496);
  expect([...CIVIC_EXTERIORS.values()].filter(style=>style==='civic')).toHaveLength(158);
});

it('uses the streamed shell datum, leaves the existing door clear and respects all four outward normals',()=>{
  const b=shell(),original=structuredClone(b);
  const faces=civicFaces(b,'school');
  expect(faces).toHaveLength(4);
  const door=faces[2]; // Last longest edge, matching facadeModules.
  expect(door.windows.length).toBeLessThan(faces[0].windows.length);
  const base=buildingGround(b);
  for(const face of faces){
    for(const item of face.blocks){
      expect(Math.abs(item.x)+item.w/2).toBeLessThan(face.edge.length/2);
      expect(item.y-item.h/2).toBeGreaterThanOrEqual(base);
      expect(item.y+item.h/2).toBeLessThan(base+b.h);
    }
    for(const item of face.windows){
      if(face===door&&item.y<base+2.8)expect(Math.abs(item.x)-1.2*item.w).toBeGreaterThan(1.45);
      expect(item.y+.9*item.h).toBeLessThan(base+b.h);
    }
  }
  expect(b).toEqual(original);
  expect(civicFaces({...b,neighbourhood:false},'school').every(f=>!f.windows.length)).toBe(true);
  expect(civicFaces(b,'school',()=>true)).toEqual([]);
  expect(civicFaces(b,'school',(x,z)=>x>3&&x<5&&z<1)).toHaveLength(3);
});

it('shares complete panels, limits visible instances and restores the fallback beyond the detail range',()=>{
  const group=new T.Group();
  const b=shell('1005891654',3.2);
  b.p=[[0,0],[17,0],[17,9],[0,9]];
  const door=civicFaces(b,'kindergarten')[2];
  expect(door.windows).toHaveLength(4);
  for(const w of door.windows)expect(Math.abs(w.x)-1.2*w.w).toBeGreaterThan(1.45);
  // Distinct shells force an overflow instead of getting deduplicated by
  // the spatial index. Piers and pictures must be admitted together.
  const crowd=Array.from({length:30},()=>({...b}));
  const layer=new CivicExteriorLayer(group,crowd);
  const meshes=group.children as T.InstancedMesh[];
  expect(meshes).toHaveLength(3);
  const releases=meshes.map(m=>vi.spyOn(m.geometry,'dispose'));
  layer.update({x:0,z:0},true);
  expect(layer.replacesWindow(b.id,{x:2,z:0})).toBe(true);
  expect(layer.replacesWindow('ordinary',{x:2,z:0})).toBe(false);
  expect(meshes[2].count).toBeGreaterThan(20);
  for(const mesh of meshes){
    expect(mesh.visible).toBe(true);
    expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count*.4);
    expect(mesh.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
  }
  layer.update({x:900,z:900});
  expect(meshes.every(mesh=>!mesh.visible&&!mesh.count)).toBe(true);
  expect(layer.replacesWindow(b.id,{x:2,z:0})).toBe(false);
  layer.dispose();layer.dispose();
  expect(group.children).toHaveLength(0);
  for(const release of releases)expect(release).toHaveBeenCalledTimes(1);
});
