import * as T from 'three';
import {expect,it} from 'vitest';
import {RiniaFountain} from './RiniaFountain';
import {LANDMARK_DATA} from './landmarkData.mjs';

it('keeps the Career fans on the three mapped nozzles and animates them without buffer uploads',()=>{
 const fountain=new RiniaFountain(true,true);
 const spray=fountain.group.getObjectByName('Parku Rinia animated fountain jets') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
 const pool=fountain.group.getObjectByName('Parku Rinia fountain water') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const p=spray.geometry.getAttribute('position') as T.BufferAttribute;
 const uv=spray.geometry.getAttribute('uv');
 try{
  expect(fountain.group.children).toHaveLength(3);
  expect(spray.isMesh).toBe(true);
  expect(spray.material.forceSinglePass).toBe(true);
  expect(spray.geometry.index!.count/3).toBeLessThanOrEqual(660);
  const jets=LANDMARK_DATA.fountain.jets;
  const starts=jets.map(()=>0);
  let worstOffset=0,peak=0,lowest=Infinity,maxRadius=0;
  for(let i=0;i<p.count;i+=2){
   const distances=jets.map(({p:[x,z]})=>Math.hypot(p.getX(i)-x,p.getZ(i)-z));
   const radius=Math.min(...distances),t=uv.getY(i);
   if(t===0&&radius<.001)starts[distances.indexOf(radius)]++;
   if(t===0||t===1)worstOffset=Math.max(worstOffset,Math.abs(p.getY(i)-pool.position.y));
   lowest=Math.min(lowest,p.getY(i));
   peak=Math.max(peak,p.getY(i));
   maxRadius=Math.max(maxRadius,radius);
  }
  expect(starts).toEqual([11,11,11]);
  expect(maxRadius).toBeCloseTo(1.64,3);
  expect(worstOffset).toBeLessThan(.001);
  expect(lowest).toBeCloseTo(pool.position.y,3);
  expect(peak).toBeLessThan(2.1);
  const uniforms=(material:T.Material,source:typeof T.ShaderLib.basic)=>{
   const shader={...source,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
   material.onBeforeCompile(shader,{} as T.WebGLRenderer);
   return shader.uniforms;
  };
  const time=uniforms(spray.material,T.ShaderLib.basic).taivaniTime;
  const water=uniforms(pool.material,T.ShaderLib.standard);
  expect(time).toBe(water.taivaniTime);
  // Each fan's first outer stream hits the water on its own foam axis.
  const axes=water.taivaniAxes.value as T.Vector2[];
  jets.forEach(({p:[x,z]},j)=>{
   const end=j*p.count/jets.length+20;
   expect(p.getX(end)-x).toBeCloseTo(maxRadius*axes[j].x,3);
   expect(p.getZ(end)-z).toBeCloseTo(maxRadius*axes[j].y,3);
  });
  const version=p.version;
  fountain.update(5);
  expect(time.value).toBe(3);
  fountain.update(7,{x:800,z:800});
  expect(fountain.group.visible).toBe(false);
  expect(time.value).toBe(3);
  fountain.update(9,undefined,true);
  expect(time.value).toBe(0);
  expect(p.version).toBe(version);
 }finally{fountain.dispose();}
});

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
