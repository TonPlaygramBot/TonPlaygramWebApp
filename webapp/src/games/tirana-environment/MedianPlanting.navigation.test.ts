// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {ribbonExclusion,segmentDistance} from '../tirana-street-detail/roadDetailCore.mjs';
import {hedgePanels,MedianPlanting} from './MedianPlanting';

const nearby=WORLD.roads.filter(({a,b})=>Math.min(a[0],b[0])<-1150 && Math.max(a[0],b[0])>-1328 &&
  Math.min(a[1],b[1])<510 && Math.max(a[1],b[1])>95);
const clear=()=>false;
const panels=hedgePanels(nearby,clear);

it('fits clipped hedge panels between the mapped carriageways and preserves crossings at both ends',()=>{
  expect(panels.some(p=>p.z<150)).toBe(true);
  expect(panels.some(p=>p.z>400 && p.z<430)).toBe(true);
  expect(panels.some(p=>p.z>470)).toBe(true);
  expect(panels.some(p=>Math.abs(p.z-190)<18 || Math.abs(p.z-304)<4 || Math.abs(p.z-450)<12)).toBe(false);
  let clearance=Infinity;
  for(const {x,z,yaw,width,length} of panels) {
    for(const u of [-.5,0,.5]) for(const v of [-.5,0,.5]){
      const sx=x+v*length*Math.sin(yaw)+u*width*Math.cos(yaw);
      const sz=z+v*length*Math.cos(yaw)-u*width*Math.sin(yaw);
      for (const r of nearby) {
        if (r.tunnel || r.bridge) continue;
        clearance=Math.min(clearance,segmentDistance(sx,sz,r.a,r.b)-r.w/2);
      }
    }
  }
  expect(clearance).toBeGreaterThan(.09);
  expect(hedgePanels(nearby.filter(r=>r.a[1]>r.b[1]),clear)).toHaveLength(0);
});

it('clips a new footpath and the active Racing ribbon without relocating the other panels',()=>{
  const track=ribbonExclusion({width:8,points:[[-1275,356],[-1180,356],[-1180,350],[-1275,350]]});
  const cut=hedgePanels([...nearby,{a:[-1300,332],b:[-1200,332],w:3}],track);
  expect(cut.length).toBeLessThan(panels.length);
  expect(cut.some(p=>p.z>=345 && p.z<=361 || Math.abs(p.z-332)<2)).toBe(false);
  expect(cut.filter(p=>p.z>390)).toEqual(panels.filter(p=>p.z>390));
});

it('limits leaf detail to nearby viewers, switches battery quality at rest and releases both instance buffers',()=>{
  const layer=new MedianPlanting(nearby,clear);
  const [core,leaves]=layer.group.children as T.InstancedMesh[];
  const material=vi.spyOn(core.material as T.Material,'dispose');
  const geometry=vi.spyOn(leaves.geometry,'dispose');
  const dispose=vi.spyOn(leaves,'dispose');
  const viewer={x:-1228,z:356};
  layer.update(viewer);
  expect(core.count).toBeGreaterThan(leaves.count);
  expect(leaves.count).toBeGreaterThan(0);
  expect(leaves.count).toBeLessThanOrEqual(26);
  expect(core.material).toBe(leaves.material);
  layer.update(viewer,true);
  expect(leaves.visible).toBe(false);
  expect(core.visible).toBe(true);
  layer.update({x:0,z:0});
  expect(core.visible).toBe(false);
  layer.dispose();layer.dispose();
  expect(layer.group.children).toHaveLength(0);
  for (const release of [material,geometry,dispose]) expect(release).toHaveBeenCalledTimes(1);
});
