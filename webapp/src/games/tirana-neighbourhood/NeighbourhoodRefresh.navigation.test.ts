// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { NeighbourhoodLayer } from './NeighbourhoodLayer';
import { NEIGHBOURHOOD } from './data.mjs';
import { KIT_IDS } from './assets.mjs';
import { reviewedRetailSites } from '../tirana-street-life/reviewedRetailSites.mjs';
import { withVerifiedNeighbourhoodStorefront } from './verifiedStorefrontAnchors.mjs';
import { nearbyIndex } from '../tirana-street-life/streetModels.mjs';

function fixture() {
  // Actual mapped Grand and reviewed storefront positions; no external
  // GLB requests, canvas or shader work is needed to exercise selection.
  const grand=NEIGHBOURHOOD.buildings.find(b=>b.id==='548100908')!;
  const x=grand.p.reduce((s:number,p:number[])=>s+p[0]/grand.p.length,0),
    z=grand.p.reduce((s:number,p:number[])=>s+p[1]/grand.p.length,0);
  const nearGrand={x,z}, boundary={x:x+300,z};
  const hero=new T.Group(), fallback=new T.Group();
  const kits=new Map(KIT_IDS.map(id=>{
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),48);
    mesh.count=0;return [id,[mesh]] as const;
  }));
  const sites=reviewedRetailSites(NEIGHBOURHOOD.storefronts).map(withVerifiedNeighbourhoodStorefront);
  const mapped=vi.fn(), furniture=vi.fn(), oldTown=vi.fn(), labels=vi.fn();
  const layer=Object.assign(Object.create(NeighbourhoodLayer.prototype),{
    dead:false,last:-Infinity,lastX:Infinity,lastZ:Infinity,
    group:new T.Group(),mapped:{update:mapped,heroFallbacks:new Map([['548100908',fallback]])},
    parkFurniture:{update:furniture},oldTown:{update:oldTown},
    districtSites:{},request:vi.fn(),labels:{update:labels},
    near:nearbyIndex(sites),kits,heroes:new Map([['548100908',{object:hero,x,z}]]),
    dummy:new T.Object3D()
  }) as NeighbourhoodLayer;
  const dispose=()=>{for(const [mesh] of kits.values()){
    mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
  }};
  return {layer,hero,fallback,kits,nearGrand,boundary,mapped,furniture,oldTown,labels,dispose};
}

it('changes the real Grand visibility threshold immediately on battery toggle and refreshes nearby kit slots on a camera cut',()=>{
  const f=fixture();
  try{
    f.layer.update(0,f.boundary,false);
    expect(f.hero.visible).toBe(true);
    expect(f.fallback.visible).toBe(false);
    expect(f.labels).toHaveBeenCalledTimes(1);
    f.layer.update(1/60,f.boundary,true);
    expect(f.hero.visible).toBe(false);
    expect(f.fallback.visible).toBe(true);
    expect(f.labels).toHaveBeenCalledTimes(2);
    expect(f.labels.mock.calls[1][2]).toBe(true);
    f.layer.update(2/60,f.nearGrand,true);
    expect(f.hero.visible).toBe(true);
    expect(f.fallback.visible).toBe(false);
    expect(f.labels).toHaveBeenCalledTimes(3);
    expect([...f.kits.values()].reduce((n,[mesh])=>n+mesh.count,0)).toBe(4);
    expect(f.mapped).toHaveBeenCalledTimes(3);
  }finally{f.dispose();}
});

it('preserves the regular nearby viewer cadence and async-load reset',()=>{
  const f=fixture();
  try{
    f.layer.update(0,f.boundary,false);
    f.layer.update(.1,{x:f.boundary.x+3,z:f.boundary.z},false);
    expect(f.labels).toHaveBeenCalledTimes(1);
    expect(f.mapped).toHaveBeenCalledTimes(2);
    f.layer.update(.21,{x:f.boundary.x+5,z:f.boundary.z},false);
    expect(f.labels).toHaveBeenCalledTimes(2);
    f.layer.update(.22,{x:f.boundary.x+5,z:f.boundary.z},false);
    expect(f.labels).toHaveBeenCalledTimes(2);
    // Same last=-Infinity reset used by the successful GLTF load callback.
    (f.layer as unknown as {last:number}).last=-Infinity;
    f.layer.update(.23,{x:f.boundary.x+5,z:f.boundary.z},false);
    expect(f.labels).toHaveBeenCalledTimes(3);
    f.layer.update(-1,{x:f.boundary.x+5,z:f.boundary.z},false);
    expect(f.labels).toHaveBeenCalledTimes(4);
    expect(f.mapped).toHaveBeenCalledTimes(6);
  }finally{f.dispose();}
});
