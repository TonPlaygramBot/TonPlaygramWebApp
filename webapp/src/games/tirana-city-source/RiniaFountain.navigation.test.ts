import * as T from 'three';
import {expect,it} from 'vitest';
import {RiniaFountain} from './RiniaFountain';
import {LANDMARK_DATA} from './landmarkData.mjs';

it('keeps the mapped fountain extents and uses existing jets for its visual ripples',()=>{
 const fountain=new RiniaFountain(true);
 try{
  const pool=fountain.group.getObjectByName('Parku Rinia fountain water') as T.Mesh;
  const position=pool.geometry.getAttribute('position');
  expect(position.count).toBe(LANDMARK_DATA.fountain.p.length);
  const material=pool.material as T.MeshStandardMaterial;
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect((shader.uniforms.taivaniJets.value as T.Vector2[]).map(v=>v.toArray())).toEqual(LANDMARK_DATA.fountain.jets.map(j=>j.p));
  expect(shader.fragmentShader).toContain('mat3(viewMatrix)');
  expect(pool.position.y).toBe(.22);
  expect(fountain.group.children).toHaveLength(3);
 }finally{fountain.dispose();}
});

it('keeps 144 particles in safe existing bounds, freezes the shader and geometry in Battery, and cleans up once',()=>{
 const fountain=new RiniaFountain(true);
 const pool=fountain.group.getObjectByName('Parku Rinia fountain water') as T.Mesh;
 const spray=fountain.group.getObjectByName('Parku Rinia animated fountain jets') as T.Points;
 const pos=spray.geometry.getAttribute('position') as T.BufferAttribute;
 const material=pool.material as T.MeshStandardMaterial;
 const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
 material.onBeforeCompile(shader,{} as T.WebGLRenderer);
 fountain.update(5);
 expect(shader.uniforms.taivaniTime.value).toBe(3);
 expect(pos.count).toBe(144);
 for(let i=0;i<pos.count;i++){
  const [x,z]=LANDMARK_DATA.fountain.jets[Math.floor(i/48)].p;
  expect(Math.hypot(pos.getX(i)-x,pos.getZ(i)-z)).toBeLessThanOrEqual(2.001);
  expect(pos.getY(i)).toBeGreaterThanOrEqual(.219);
  expect(pos.getY(i)).toBeLessThanOrEqual(5.621);
 }
 fountain.update(10,undefined,true);
 const version=pos.version;
 expect(shader.uniforms.taivaniTime.value).toBe(0);
 fountain.update(12,undefined,true);
 expect(pos.version).toBe(version);
 let disposed=0;
 material.addEventListener('dispose',()=>disposed++);
 fountain.dispose();fountain.dispose();
 expect(disposed).toBe(1);
 expect(fountain.group.children).toHaveLength(0);
});
