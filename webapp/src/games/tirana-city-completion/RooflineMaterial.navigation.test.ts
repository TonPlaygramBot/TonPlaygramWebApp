import * as T from 'three';
import {expect,it} from 'vitest';
import {Roofline} from './Roofline';
import {rooflineLayout,type RoofEdge} from './rooflineLayout';
import {ordinaryRoofTint} from '../tirana-neighbourhood/buildingAppearance';

const sample={id:'anonymous-roof-material-fixture',neighbourhood:true,
 p:[[25000,25000],[25008,25000],[25008,25008],[25000,25008]],h:3.6,
 tags:{building:'yes','building:levels':'1'}};
it('uses strict existing ordinary roof gate for finish without changing any mount fit',()=>{
 const before=JSON.stringify(sample);
 const layout=rooflineLayout(sample);
 expect(layout.length).toBeGreaterThan(0);
 expect(ordinaryRoofTint(sample)).not.toBeNull();
 expect(layout.every(e=>e.ordinarySurface)).toBe(true);
 expect(JSON.stringify(sample)).toBe(before);
 for(const t of [{operator:'known'},{access:'private'},{emergency:'yes'},{security:'yes'}]){
  const protectedSample={...sample,tags:{...sample.tags,...t}};
  expect(ordinaryRoofTint(protectedSample)).toBeNull();
  const protectedLayout=rooflineLayout(protectedSample);
  expect(protectedLayout.every(e=>!e.ordinarySurface)).toBe(true);
  expect(protectedLayout.map(({ordinarySurface,...edge})=>edge))
   .toEqual(layout.map(({ordinarySurface,...edge})=>edge));
 }
 const reviewed={...sample,reviewedWall:0xc7b6a1};
 expect(ordinaryRoofTint(reviewed)).toBeNull();
 expect(rooflineLayout(reviewed).every(e=>!e.ordinarySurface)).toBe(true);
 expect(rooflineLayout({...sample,name:'known building'})).toEqual([]);
});

it('retains original hard mesh normals and gates radial zinc shading to the long round run',()=>{
 const group=new T.Group(),layer=new Roofline(group);
 const edge:RoofEdge={x:0,y:3.6,z:0,yaw:0,width:5.9,height:1,tint:0xcc714f,profile:0,
   pipe:{x:2.3,y:3.6,z:0,yaw:0,width:1,height:1,tint:0x696668},
   shades:[{x:-1.6,y:2.95,z:0,yaw:0,width:1.8,height:.9,depth:1,tint:0xbc4937}],sills:[],ordinarySurface:true};
 try{
  const meshes=group.children as T.InstancedMesh[];
  // At all capacities the material mask costs precisely 118 bytes per
  // existing Roofline owner, not per queued source building or frame.
  expect(meshes.reduce((n,m)=>n+m.geometry.getAttribute('ordinaryRoofMaterial').array.byteLength,0)).toBe(118);
  layer.update([edge],{x:0,z:1},false);
  expect(meshes.map(m=>m.count)).toEqual([1,0,1,1]);
  expect(meshes.map(m=>m.geometry.getAttribute('ordinaryRoofMaterial').getX(0))).toEqual([1,0,1,0]);
  expect((meshes[0].geometry.getAttribute('ordinaryRoofMaterial') as T.InstancedBufferAttribute).updateRanges).toEqual([{start:0,count:1}]);
  const pipe=meshes[2].geometry,uv=pipe.getAttribute('uv'),p=pipe.getAttribute('position');
  let round=0,hard=0;
  for(let i=0;i<p.count;i++){
   if(uv.getY(i)===6){
    expect(Math.hypot(p.getX(i),p.getZ(i)-.092)).toBeCloseTo(.055,6);
    round++;
   }else hard++;
  }
  expect(round).toBeGreaterThan(0);expect(hard).toBeGreaterThan(round);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  const mat=meshes[0].material as T.MeshStandardMaterial;
  mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('if(ordinaryRoofMaterial>.5 && uv.y>5.5)');
  expect(shader.vertexShader).toContain('oldFinish=uv.y>3.5?(uv.y>4.5?0.:2.):uv.y');
  expect(shader.fragmentShader).toContain('metalnessFactor=mix(metalnessFactor,.46,zinc)');
  expect(shader.fragmentShader).toContain('roughnessFactor=mix(roughnessFactor,.50,zinc)');
  expect(Object.keys(shader.uniforms)).toHaveLength(0);
  const matrices=meshes.map(m=>Array.from(m.instanceMatrix.array));
  layer.update([{...edge,ordinarySurface:false}],{x:0,z:1},false);
  expect(meshes.map(m=>m.count)).toEqual([1,0,1,1]);
  expect(meshes.map(m=>m.geometry.getAttribute('ordinaryRoofMaterial').getX(0))).toEqual([0,0,0,0]);
  expect(meshes.map(m=>Array.from(m.instanceMatrix.array))).toEqual(matrices);
 }finally{layer.dispose();}
});
