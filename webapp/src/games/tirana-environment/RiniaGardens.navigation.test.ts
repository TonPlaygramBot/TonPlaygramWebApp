import {expect,it} from 'vitest';
import * as T from 'three';
import {RiniaGardens} from './RiniaGardens';
import {RINIA_SEATS} from './riniaGardens.mjs';
import {BENCHES} from '../tirana-neighbourhood/benchSites.mjs';
import {benchKit} from '../tirana-neighbourhood/BenchKits';

it('lays eight stones along each mapped bench and keeps the four feet off the joints',()=>{
  const layer=new RiniaGardens();
  layer.update({x:-64,z:310});
  const paving=layer.group.getObjectByName('Rinia:pond-and-bench-paving') as T.Mesh;
  const p=paving.geometry.getAttribute('position');
  for(const [id,x,z] of RINIA_SEATS){
    const [,bx,bz,yaw,width,style]=BENCHES.find(row=>row[0]===id)!;
    expect([bx,bz]).toEqual([x,z]);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const local=(i:number)=>{
      const dx=p.getX(i)-x,dz=p.getZ(i)-z;
      return [dx*c-dz*s,dx*s+dz*c];
    };
    const tiles:number[][]=[];
    for(let i=0;i<p.count;i+=6){
      if(Math.abs(p.getY(i)-.083)>.00001||Math.hypot(p.getX(i)-x,p.getZ(i)-z)>1.65)continue;
      const [u,v]=local(i),[u1,v1]=local(i+1),[u2,v2]=local(i+2);
      expect(u1).toBeCloseTo(u,4);
      expect(v1).toBeCloseTo(v2,4);
      tiles.push([u,v,u2,v2]);
    }
    expect(tiles).toHaveLength(8);
    // Check each complete sole, as a centre point can hide an overhang
    // at the walkway edge or across the gap between stones.
    const kit=benchKit(style),pos=kit.getAttribute('position');
    const feet=new Map<string,number[][]>();
    for(let i=0;i<pos.count;i++){
      if(Math.abs(pos.getY(i))>1e-5)continue;
      const u=pos.getX(i)*width/165,v=pos.getZ(i),key=[Math.sign(u),Math.sign(v)].join('/');
      if(!feet.has(key))feet.set(key,[]);
      feet.get(key)!.push([u,v]);
    }
    expect(feet.size).toBe(4);
    for(const points of feet.values()){
      expect(tiles.some(([a,b,c,d])=>points.every(([u,v])=>a<u&&u<c&&b<v&&v<d))).toBe(true);
    }
    kit.dispose();
  }
  layer.dispose();
});

it('stages Taivani flowers once, throttles upload and lowers the battery budget',()=>{
  const layer=new RiniaGardens();
  layer.update({x:800,z:800});
  expect(layer.group.children).toHaveLength(0);
  const viewer={x:-64,z:310};
  layer.update(viewer);
  expect(layer.group.children).toHaveLength(4);
  const petals=layer.group.getObjectByName('Rinia:flowers') as T.InstancedMesh;
  const borders=layer.group.getObjectByName('Rinia:clipped-borders') as T.InstancedMesh;
  expect(petals.count).toBeGreaterThan(36);
  expect(petals.count).toBeLessThanOrEqual(110);
  expect(borders.count).toBeLessThanOrEqual(260);
  const version=petals.instanceMatrix.version;
  layer.update({x:viewer.x+1,z:viewer.z});
  expect(petals.instanceMatrix.version).toBe(version);
  layer.update(viewer,true);
  expect(petals.count).toBeLessThanOrEqual(36);
  expect(borders.count).toBeLessThanOrEqual(118);
  expect(petals.instanceMatrix.version).toBe(version+1);
  layer.update({x:400,z:790},true);
  expect(layer.group.visible).toBe(false);
  let released=0;
  layer.group.traverse(obj=>{
    if(obj instanceof T.Mesh)obj.geometry.addEventListener('dispose',()=>released++);
  });
  layer.dispose();layer.dispose();
  expect(released).toBe(4);
  expect(layer.group.children).toHaveLength(0);
});

it('fully excludes edging and planting when a racing ribbon spans the park',()=>{
  const layer=new RiniaGardens(()=>true);
  layer.update({x:-77,z:390});
  expect(layer.group.children).toHaveLength(0);
  layer.dispose();
});

it('keeps every mapped flag and pond vertex in place and marks only seat flag tops',()=>{
 const before=new RiniaGardens(),after=new RiniaGardens(undefined,true);
 try {
  before.update({x:-64,z:310});after.update({x:-64,z:310});
  const name='Rinia:pond-and-bench-paving';
  const a=before.group.getObjectByName(name) as T.Mesh;
  const b=after.group.getObjectByName(name) as T.Mesh;
  expect(before.group.children.length).toBe(after.group.children.length);
  expect(a.geometry.getAttribute('position').array).toEqual(b.geometry.getAttribute('position').array);
  expect(a.geometry.getAttribute('normal').array).toEqual(b.geometry.getAttribute('normal').array);
  expect(a.geometry.getAttribute('color').array).toEqual(b.geometry.getAttribute('color').array);
  const mark=b.geometry.getAttribute('riniaFlagMetres'),p=b.geometry.getAttribute('position');
  let marked=0;
  for(let i=0;i<mark.count;i++){
   if(mark.getX(i)===0&&mark.getY(i)===0)continue;
   expect(p.getY(i)).toBeCloseTo(.083,4);
   marked++;
  }
  expect(marked).toBe(RINIA_SEATS.length*8*4);
  expect(a.geometry.hasAttribute('riniaFlagMetres')).toBe(false);
 }finally{before.dispose();after.dispose();}
});
