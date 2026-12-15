import {expect,test} from 'vitest';
import * as T from 'three';
import {wallClearance,installCentralMinerals} from './mineralFinish';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {appendBuildingShell,shellGeometry,type ShellBatch} from './buildingShell';
import {MappedBuildingCells} from './MappedBuildingCells';

test('grade and upper contact use local elevation and spare protected and raised surfaces',()=>{
 const g=new T.BoxGeometry(5,12,3).translate(0,98,0);
 const p=g.getAttribute('position'),n=g.getAttribute('normal');
 for(const raised of [true,false]){
  wallClearance(g,92,104,raised);
  const edges=g.getAttribute('cityClearance');
  expect(edges.array.byteLength).toBe(2*p.count);
  for(let i=0;i<p.count;i++){
   const horizontal=Math.abs(n.getY(i))>.5;
   expect(edges.getX(i)).toBe(horizontal||raised?255:2*(p.getY(i)-92));
   expect(edges.getY(i)).toBe(horizontal?255:2*(104-p.getY(i)));
  }
 }
 wallClearance(g,92,104,false,false);
 expect(g.getAttribute('cityClearance').array.every(x=>x===255)).toBe(true);
 g.dispose();
});

test('compact and direct shells have matching contact distances including inner courtyards',()=>{
 const b={id:'a',p:[[0,0],[14,0],[14,21],[0,21]],holes:[[[2,3],[2,6],[5,6],[5,3]]],h:13,tags:{building:'yes'}};
 function make(batch?:ShellBatch){
  const pos:number[]=[],rgb:number[]=[],facades:number[]=[],windows:number[]=[],edges:number[]=[];
  appendBuildingShell(b,pos,rgb,facades,windows,undefined,batch,edges);
  return shellGeometry(pos,rgb,facades,windows,batch,edges);
 }
 const a=make(),baked=make({indices:[],normals:[],uv:[]}),other=baked.toNonIndexed();
 for(const attr of ['position','cityWindow','cityClearance'])
  expect(a.getAttribute(attr).array).toEqual(other.getAttribute(attr).array);
 expect(new Set(a.getAttribute('cityClearance').array)).toEqual(new Set([255,0,26]));
 a.dispose();baked.dispose();other.dispose();
});

test('only nearby batches cast with the existing sun and battery can turn them off',()=>{
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([],wall,glass,false,false,true);
 const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),wall);
 cells.update({x:0,z:0},false);
 cells['shadowBatch'](mesh); expect(mesh.castShadow).toBe(true);
 cells.update({x:0,z:0},true);
 cells['shadowBatch'](mesh); expect(mesh.castShadow).toBe(false);
 cells.update({x:440,z:127},false);
 cells['shadowBatch'](mesh); expect(mesh.castShadow).toBe(false);
 cells.dispose();mesh.geometry.dispose();wall.dispose();glass.dispose();
});

test('normal relief reuses colour samples and preserves the existing shader callbacks',()=>{
 for(const central of [true,false]){
  const m=new T.MeshStandardMaterial();
  m.onBeforeCompile=shader=>{shader.fragmentShader+='\n// upstream';};
  const layer=central?installCentralMinerals(m):installFacadePhotomaterials(m,undefined,false);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('vClearance = cityClearance');
  expect(shader.fragmentShader).toContain('// upstream');
  expect(shader.fragmentShader).toContain('dFdx(cityLuma)');
  expect(shader.fragmentShader).toContain('cityWeight');
  expect(shader.fragmentShader).not.toContain('undefined');
  expect(Object.keys(shader.uniforms)).toHaveLength(central?0:4);
  if(layer)layer.dispose();
  m.dispose();
 }
});
