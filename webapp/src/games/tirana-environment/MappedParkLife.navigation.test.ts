import {TRANSIT_SITES} from '../tirana-street-life/transitSites';
import {expect,it} from 'vitest';
import * as T from 'three';
import {MappedParkLife} from './MappedParkLife';
import {overParkApron} from './parkAprons';
import {parkGeometry} from './parkEquipment';
import {PARK_FITTINGS} from './parkFittings.mjs';

it('fits full three-dimensional models in the reserved disc and clears all grass grid seams',()=>{
  for(const [kit,r] of [['bench',1.2],['lookout',3.1],['swings',3.1],['rocker',1.75]] as const){
    const g=parkGeometry(kit),p=g.getAttribute('position');
    let bound=0;
    for(let i=0;i<p.count;i++)bound=Math.max(bound,Math.hypot(p.getX(i),p.getZ(i)));
    expect(bound).toBeLessThan(r);
    expect(g.index!.count/3).toBeLessThan(3000);
    expect(g.getAttribute('color').count).toBe(p.count);
    g.dispose();
  }
  for(const [,x,z,,r] of PARK_FITTINGS){
    for(const d of [-r,r]){
      expect(overParkApron(x+d,z,.3)).toBe(true);
      expect(overParkApron(x,z+d,.3)).toBe(true);
    }
  }
  expect(overParkApron(1e4,-1e4,.3)).toBe(false);
});

it('batches park sites by kit, refreshes on a paused camera move, drops shadows on battery and disposes once',()=>{
  const layer=new MappedParkLife();
  expect(layer.group.children).toHaveLength(0);
  const park=layer.sites.find(s=>s.id==='way/1060269447')!;
  layer.update(0,park);
  const batches=layer.group.children as T.InstancedMesh[];
  const count=()=>batches.reduce((sum,m)=>sum+m.count,0);
  expect(count()).toBeGreaterThan(0);
  expect(count()).toBeLessThanOrEqual(24);
  const swings=batches.find(m=>m.name.endsWith('swings'))!;
  const m=new T.Matrix4();
  swings.getMatrixAt(0,m);
  expect(m.elements[12]).toBeCloseTo(park.x);
  expect(m.elements[14]).toBeCloseTo(park.z);
  layer.update(0,park,true);
  expect(count()).toBeLessThanOrEqual(10);
  expect(batches.filter(m=>m.visible).every(m=>!m.castShadow)).toBe(true);
  for(const site of layer.sites)layer.update(0,site);
  expect(batches).toHaveLength(4);
  layer.update(0,{x:60000,z:30000});
  expect(count()).toBe(0);
  let releases=0;
  for(const mesh of batches){
    mesh.addEventListener('dispose',()=>releases++);
    mesh.geometry.addEventListener('dispose',()=>releases++);
  }
  (swings.material as T.Material).addEventListener('dispose',()=>releases++);
  layer.dispose();layer.dispose();layer.update(1,park);
  expect(releases).toBe(9);
  expect(layer.group.children).toHaveLength(0);
});

it('does not let a crossing race ribbon cut through the edge of a playground',()=>{
  const [,x,z,,r]=PARK_FITTINGS[0];
  const layer=new MappedParkLife({track:{width:5,points:[[x+r+2,z-15],[x+r+2,z+15]]}});
  expect(layer.sites.some(s=>s.x===x&&s.z===z)).toBe(false);
  expect(layer.sites.length).toBeGreaterThan(0);
  layer.dispose();
});

it('keeps rotating grass off the fixing beds at Rinia and across mapped transit sites',()=>{
  let racks=0;
  for(const [,x,z,yaw,kind] of TRANSIT_SITES){
    if(kind==='post')continue;
    if(kind==='rack')racks++;
    const dx=kind==='rack'?.94:1.768, dz=kind==='rack'?.902:.75;
    for(const a of [-dx,dx])for(const b of [-dz,dz]){
      expect(overParkApron(x+a*Math.cos(yaw)+b*Math.sin(yaw),
        z+b*Math.cos(yaw)-a*Math.sin(yaw),.33)).toBe(true);
    }
  }
  expect(racks).toBe(131);
});
