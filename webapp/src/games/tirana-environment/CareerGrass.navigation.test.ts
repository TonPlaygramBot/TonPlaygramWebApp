// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {aliDemiSurfaces} from '../tiranastreets-november/shared/aliDemiRecreation.mjs';
import {GroundDetailLayer} from './GroundDetailLayer';
import {ParkGroundCover} from './ParkGroundCover';
import {CareerGrass} from './CareerGrass';

it('streams blades on the active Career park mesh and preserves the paved edge',()=>{
  const recreation=aliDemiSurfaces(WORLD.origin);
  const world={...WORLD,parks:[...WORLD.parks,recreation.park],areas:[...WORLD.areas,recreation.skate,...recreation.pitches]};
  const textures=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
  let layer:GroundDetailLayer|undefined;
  try{
    layer=new GroundDetailLayer(world,{parkFinish:'leafy-lawn',useBasePaving:true});
    const cover=layer.group.getObjectByName('Tirana:3D park grass and groundcover')!;
    const feet={x:-45,z:310};
    layer.setCareerFootfall(true,1,feet,.08,false);
    layer.update(feet);
    const mesh=cover.children[0] as CareerGrass['mesh'];
    expect(mesh).toBeDefined();
    expect(cover.children).toHaveLength(1);
    // Rinia lawn. One draw covers more than 100k individually tapered blades.
    const blades=mesh.geometry.index!.count/3;
    expect(mesh.geometry.instanceCount*blades).toBeGreaterThan(100000);
    const lawn=mesh.geometry.getAttribute('grassSite');
    expect(layer.careerLawnAt(lawn.getX(0),lawn.getZ(0))).toBe(true);
    const paving={x:68.39450073242188,z:778.3463134765625};
    layer.update(paving);
    expect(layer.careerLawnAt(paving.x,paving.z)).toBe(false);
    const sites=mesh.geometry.getAttribute('grassSite');
    for(let i=0;i<mesh.geometry.instanceCount;i++){
      expect(Math.hypot(sites.getX(i)-paving.x,sites.getZ(i)-paving.z)).toBeGreaterThan(.4);
    }
  }finally{layer?.dispose();textures.mockRestore();}
},90000);

const square=(r:number)=>[[-r,-r],[-r,r],[r,r],[r,-r]];

it('excludes holes and fixtures, only refreshes entering sites, and scales down on battery',()=>{
  const blocked=vi.fn((x:number,z:number,r:number)=>Math.hypot(x-3,z)<.5+r);
  const scan=new T.Texture(),lawn=new T.MeshStandardMaterial({map:scan});
  const cover=new ParkGroundCover([],blocked,lawn);
  expect(cover.containsLawn(5,0)).toBe(false);
  cover.add([[square(30),square(1)]],.061);
  expect(cover.containsLawn(5,0)).toBe(true);
  expect(cover.containsLawn(0,0)).toBe(false);
  expect(cover.containsLawn(3,0)).toBe(false);
  expect(cover.containsLawn(29.95,0)).toBe(false);
  cover.setCareerFootfall(true,0,{x:0,z:0},.08,false);
  cover.update({x:0,z:0});
  const mesh=cover.group.children[0] as CareerGrass['mesh'];
  const sites=mesh.geometry.getAttribute('grassSite') as T.InterleavedBufferAttribute;
  const count=mesh.geometry.instanceCount,version=sites.data.version;
  expect(mesh.material.map).toBe(scan);
  expect(count).toBeGreaterThan(600);
  expect(count*mesh.geometry.index!.count/3).toBeLessThan(120000);
  expect(sites.data.updateRanges).toEqual([{start:0,count:count*6}]);
  let minHole=Infinity,minFixture=Infinity;
  for(let i=0;i<count;i++){
    const x=sites.getX(i),z=sites.getZ(i);
    minHole=Math.min(minHole,Math.hypot(Math.max(0,Math.abs(x)-1),Math.max(0,Math.abs(z)-1)));
    minFixture=Math.min(minFixture,Math.hypot(x-3,z));
  }
  expect(minHole).toBeGreaterThan(.4);
  expect(minFixture).toBeGreaterThan(.9);
  blocked.mockClear();
  for(let frame=1;frame<=120;frame++){
    const p={x:frame/160,z:0};
    cover.setCareerFootfall(true,frame/60,p,.08,false);
    cover.update(p);
  }
  expect(blocked).not.toHaveBeenCalled();
  expect(sites.data.version).toBe(version);
  cover.update({x:1,z:0});
  expect(blocked.mock.calls.length).toBeLessThan(count/5);
  expect(sites.data.version).toBe(version+1);
  cover.update({x:1,z:0},true);
  expect(mesh.geometry.instanceCount).toBeLessThan(count*.5);
  cover.update({x:200,z:-350});
  expect(mesh.visible).toBe(false);
  expect(mesh.geometry.instanceCount).toBe(0);
  cover.setCareerFootfall(false,3,undefined,.08,false);
  expect(cover.group.children).toHaveLength(0);
  expect(lawn.color.getHex()).toBe(0xffffff);
  cover.dispose();lawn.dispose();scan.dispose();
});

it('keeps the terrain pass and turns resolved travel into separate fading grass contacts',()=>{
  const grass=new CareerGrass();
  try{
    const mat=grass.mesh.material;
    const shader={...T.ShaderLib.lambert,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain('#include <project_vertex>');
    expect(shader.vertexShader).toContain('abs(stepAt.z-grassSite.y)');
    expect(shader.vertexShader).toContain('h * flex');
    expect(shader.vertexShader).toContain('uniform vec2 grassStepDirections[4]');
    expect(shader.vertexShader).toContain('min(dot(heel,heel),dot(toe,toe))');
    const steps=shader.uniforms.grassSteps.value as T.Vector4[];
    const direction=shader.uniforms.grassStepDirections.value as T.Vector2[];
    grass.footfall(1,{x:1,z:2,heading:-Math.PI/2},.08,false);
    expect(steps[0].x).toBeCloseTo(1);
    expect(steps[0].y).toBeCloseTo(2.095);
    expect(steps[1].y).toBeCloseTo(1.905);
    expect(steps[0].w).toBe(1);
    grass.footfall(1.1,{x:1.35,z:2},.08,false);
    expect(steps[0].x).toBeCloseTo(1); // No sliding shoe pressure
    grass.footfall(1.2,{x:1.6,z:2},.08,false);
    expect(steps[0].x).toBeCloseTo(1.52);
    expect(steps[0].y).toBeCloseTo(1.905);
    expect(direction[0].x).toBeCloseTo(1);
    expect(direction[0].y).toBeCloseTo(0);
    grass.footfall(1.3,undefined,.08,true);
    expect(steps[0].w).toBeGreaterThan(.9);
    expect(steps[0].w).toBeLessThan(1);
    expect(shader.uniforms.grassView.value.w).toBe(0);
    grass.footfall(3.1,undefined,.08,false);
    expect(steps.every(p=>p.w===0)).toBe(true);
    grass.footfall(4,{x:1,z:2},.08,false);
    grass.footfall(0,undefined,.08,false);
    expect(steps.every(p=>p.w===0)).toBe(true);
  }finally{grass.dispose();}
});
