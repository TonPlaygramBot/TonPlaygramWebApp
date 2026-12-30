// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {cityAltitude} from '../../tirana-east/cityTerrain.mjs';
import {replaceLegacyCityLandmarks} from '../../tirana-landmarks/legacyReplacement';
import {StaticCityView} from './StaticCityView';

function batches(longIndices=false, depths=[-140,140,-45,230]) {
  const positions:number[]=[], ids:number[]=[];
  for(const z of depths){
    const n=positions.length/3;
    positions.push(-2,0,z,2,0,z,0,3,z);
    for(let i=0;i<96;i++)ids.push(n,n+1,n+2);
  }
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(longIndices?new T.Uint32BufferAttribute(ids,1):new T.Uint16BufferAttribute(ids,1));
  return new T.Mesh(g,new T.MeshStandardMaterial());
}
for(const wide of [true,false]){
  it('restores the full '+(wide?'32':'16')+'-bit source between draws, repacking only on visibility changes',()=>{
    const view=new StaticCityView(),mesh=batches(wide),camera=new T.PerspectiveCamera(74,360/800,.1,500);
    const g=mesh.geometry, index=g.index!, original=index.array;
    view.add(mesh);
    camera.position.set(0,1.65,0);
    view.select(camera);
    expect(g.drawRange.count).toBe(96*6);
    expect(Array.from(index.array.slice(0,96*6))).toEqual([...original.slice(0,288),...original.slice(576,864)]);
    const version=index.version;
    view.restore();
    expect(g.index!.array).toBe(original);
    expect(g.drawRange).toEqual({start:0,count:Infinity});
    camera.position.x=.1;
    view.select(camera);
    expect(index.version).toBe(version);
    view.restore();
    camera.lookAt(0,1,100);
    view.select(camera);
    expect(index.version).toBe(version+1);
    expect(Array.from(index.array.slice(0,96*6))).toEqual([...original.slice(288,576),...original.slice(864)]);
    view.restore();
    camera.lookAt(100,1,0);
    view.select(camera);
    expect(mesh.visible).toBe(false);
    view.restore();
    expect(mesh.visible).toBe(true);
    mesh.visible=false;
    view.select(camera);
    view.restore();
    expect(mesh.visible).toBe(false);
  });
}

it('includes the full area of a cross-boundary triangle and relief at a distant camera',()=>{
  const camera=new T.PerspectiveCamera(20,390/844,.1,8000);
  const mesh=batches(),p=mesh.geometry.getAttribute('position');
  const x=3900,z=-600;
  const y=cityAltitude(x,z)-cityAltitude(x,z+20);
  p.setXYZ(0,x,1,z);p.setXYZ(1,x+120,3,z);p.setXYZ(2,x+120,0,z-80);
  const view=new StaticCityView();
  view.add(mesh);
  camera.position.set(x,1,z+20);camera.lookAt(x,1+y,z);
  view.select(camera);
  expect(mesh.visible).toBe(true);
  expect(mesh.geometry.index!.getX(0)).toBe(0);
  expect(mesh.geometry.drawRange.count).toBe(288);
  view.restore();
});

it('does not crop shadow casters, transformed geometry or a custom draw range',()=>{
  for(const role of ['caster','local','subset']){
    const mesh=batches(),view=new StaticCityView();
    if(role==='caster')mesh.castShadow=true;
    if(role==='local')mesh.position.set(7,0,0);
    if(role==='subset')mesh.geometry.setDrawRange(0,24);
    const range={...mesh.geometry.drawRange};
    view.add(mesh);
    view.select(new T.PerspectiveCamera());
    expect(mesh.geometry.drawRange).toEqual(range);
    expect(mesh.geometry.index!.version).toBe(0);
    view.restore();
  }
});

it('uses only the surviving panes after landmark replacement and keeps the trimmed range',()=>{
  const scene=new T.Scene(), view=new StaticCityView(), mesh=batches(true);
  mesh.material.color.setHex(0x506971);
  scene.add(mesh);
  view.add(mesh);
  const initial=mesh.geometry;
  const footprint=[[-5,-145],[5,-145],[5,-135],[-5,-135]];
  const replacement=replaceLegacyCityLandmarks(scene,[
    {id:'museum',footprint} as Parameters<typeof replaceLegacyCityLandmarks>[1][number]
  ],'tiranastreets');
  expect(replacement.removedTriangles).toBe(96);
  const final=mesh.geometry, index=final.index!.array;
  expect(final).not.toBe(initial);
  expect(final.drawRange.count).toBe(3*288);
  view.prepareBatches();
  const camera=new T.PerspectiveCamera(74,360/800,.1,500);
  view.select(camera);
  expect(final.drawRange.count).toBe(288);
  expect(final.index!.getX(0)).toBe(6);
  view.restore();
  expect(final.index!.array).toBe(index);
  expect(final.drawRange.count).toBe(3*288);
  expect(Array.from(index).every(i=>i>=3)).toBe(true);
});

it('reuses a stationary selection, respects missing batches and invalidates even subpixel motion',()=>{
  const view=new StaticCityView(),camera=new T.PerspectiveCamera(74,390/844,.1,500);
  const mesh=batches(),g=mesh.geometry,original=g.index!.array;
  const checks=vi.spyOn(T.Frustum.prototype,'intersectsBox');
  try {
    view.add(mesh);
    view.select(camera);
    const packed=g.index!.array,version=g.index!.version;
    view.restore();
    checks.mockClear();
    view.select(camera);
    expect(checks).not.toHaveBeenCalled();
    expect(g.index!.array).toBe(packed);
    expect(g.drawRange.count).toBe(576);
    expect(g.index!.version).toBe(version);
    view.restore();
    expect(g.index!.array).toBe(original);
    const late=batches();
    view.add(late);
    view.select(camera);
    expect(late.geometry.drawRange.count).toBe(576);
    view.restore();
    checks.mockClear();
    camera.position.x+=1e-7;
    view.select(camera);
    expect(checks).toHaveBeenCalled();
    view.restore();
    mesh.visible=false;
    camera.far=70;camera.updateProjectionMatrix();
    view.select(camera);
    expect(late.geometry.drawRange.count).toBe(288);
    view.restore();
    expect(mesh.visible).toBe(false);
    mesh.visible=true;
    view.select(camera);
    expect(g.drawRange.count).toBe(288);
    view.restore();
  } finally {checks.mockRestore();}
});

it('keeps all remaining triangles in order across block exits, turns and a partial last block',()=>{
  const depths=[...Array(8).fill(-80),...Array(8).fill(100),-50,60];
  const mesh=batches(true,depths),g=mesh.geometry,source=g.index!.array;
  const view=new StaticCityView(),camera=new T.PerspectiveCamera(74,360/800,.1,500);
  view.add(mesh);
  for(const sign of [-1,1,0,0,-1]){
    camera.lookAt(sign===0?1:0,0,sign);
    view.select(camera);
    const expected=depths.flatMap((z,i)=>z*sign>0?Array.from(source.slice(i*288,(i+1)*288)):[]);
    expect(mesh.visible).toBe(expected.length>0);
    if(expected.length)expect(Array.from(g.index!.array.slice(0,g.drawRange.count))).toEqual(expected);
    view.restore();
    expect(mesh.visible).toBe(true);
    expect(g.index!.array).toBe(source);
  }
});

it('leaves replacement geometry untouched and retires stale bounds after source edits',()=>{
  const mesh=batches(),g=mesh.geometry,source=g.index!.array;
  const view=new StaticCityView(),camera=new T.PerspectiveCamera(74,390/844,.1,500);
  view.add(mesh);
  view.select(camera);view.restore();
  mesh.geometry=batches().geometry;
  view.select(camera);view.restore();
  expect(mesh.geometry.drawRange.count).toBe(Infinity);
  mesh.geometry=g;
  const p=g.getAttribute('position'),version=g.index!.version;
  p.setZ(3,-10);p.needsUpdate=true;
  view.select(camera);
  expect(g.drawRange.count).toBe(Infinity);
  expect(g.index!.array).toBe(source);
  expect(g.index!.version).toBeGreaterThan(version);
  view.restore();
});

it('restores full off-camera casters when real shadows return and crops again without a camera move',()=>{
  const view=new StaticCityView(), mesh=batches(), camera=new T.PerspectiveCamera(74,360/800,.1,500);
  const g=mesh.geometry,index=g.index!,original=index.array;
  mesh.castShadow=true;
  view.add(mesh,'shell');
  view.select(camera,false);
  expect(g.drawRange.count).toBe(576);
  const packed=index.array,version=index.version;
  expect(packed).not.toBe(original);
  view.restore();
  for(let pass=0;pass<2;pass++){
    view.select(camera,true);
    expect(index.array).toBe(original);
    expect(index.version).toBe(version+1);
    expect(index.updateRanges).toEqual([{start:0,count:index.count}]);
    expect(g.drawRange.count).toBe(Infinity);
    view.restore();
  }
  view.select(camera,false);
  expect(index.version).toBe(version+2);
  expect(index.array).toBe(packed);
  expect(index.updateRanges).toEqual([{start:0,count:576}]);
  view.restore();
  expect(index.array).toBe(original);
});

for (const role of ['glass','paint','shell'] as const){
  it('separates small adjacent '+role+' spans and preserves the final incomplete span on a turn',()=>{
    const view=new StaticCityView(), mesh=batches(), camera=new T.PerspectiveCamera(74,390/844,.1,500);
    const g=mesh.geometry, page={glass:24,paint:8,shell:12}[role]*3;
    const original=g.index!.array;
    g.setIndex(new T.Uint16BufferAttribute([...original.slice(0,page),...original.slice(288,288+page+3)],1));
    view.add(mesh,role);
    view.select(camera);
    expect(g.drawRange.count).toBe(page);
    expect(g.index!.getX(0)).toBe(0);
    view.restore();
    camera.rotation.y=Math.PI;
    view.select(camera);
    expect(g.drawRange.count).toBe(page+3);
    expect(g.index!.getX(0)).toBe(3);
    view.restore();
  });
}

it('uploads only changed pages, merging skipped draws and retaining the GPU prefix on shrink',()=>{
  const depths=[...Array(8).fill(-30),...Array(8).fill(-100),-160];
  const mesh=batches(true,depths),view=new StaticCityView();
  const camera=new T.PerspectiveCamera(74,360/800,.1,50);
  const g=mesh.geometry,index=g.index!,page=96*3;
  view.add(mesh);
  const select=(far:number)=>{
    camera.far=far;
    camera.updateProjectionMatrix();
    view.select(camera);
  };
  select(50);
  expect(g.drawRange.count).toBe(8*page);
  index.clearUpdateRanges();
  view.restore();

  select(130);
  expect(index.updateRanges).toEqual([{start:8*page,count:8*page}]);
  view.restore(); // A skipped renderer pass leaves these ranges pending.
  select(200);
  expect(index.updateRanges).toEqual([{start:8*page,count:9*page}]);
  const version=index.version;
  index.clearUpdateRanges();
  view.restore();

  select(130);
  expect(g.drawRange.count).toBe(16*page);
  expect(index.version).toBe(version);
  expect(index.updateRanges).toEqual([]);
  view.restore();
});
