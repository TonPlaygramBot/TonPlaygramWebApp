// @vitest-environment node
import {it,expect} from 'vitest';
import * as T from 'three';
import {SurfaceImpactMarks} from '../SurfaceImpactMarks';
import type {Effect} from '../shared/engine.mjs';
import {PanelDents} from './PanelDents';

// glTF-style normalized 16-bit interleaved attributes, with two instances
// sharing one buffer and real Three rays through the struck panel.
function packedPanel(){
  const g=new T.PlaneGeometry(1.8,1.2,36,24);
  const src=g.getAttribute('position');
  const buffer=new T.InterleavedBuffer(new Int16Array(src.count*6),6);
  const positions=new T.InterleavedBufferAttribute(buffer,3,0,true);
  const normals=new T.InterleavedBufferAttribute(buffer,3,3,true);
  for(let i=0;i<src.count;i++){
    positions.setXYZ(i,src.getX(i),src.getY(i),src.getZ(i));
    normals.setXYZ(i,0,0,1);
  }
  g.setAttribute('position',positions);
  g.setAttribute('normal',normals);
  return {g,buffer};
}

function crash(id:number,dent?:number,scrape?:number){
  return {id,kind:'crash',at:0,panelScuffs:[
    {objectId:'vehicle',x:0,y:.67,z:-2.25,nx:0,ny:0,nz:-1,size:.23,dent,scrape}
  ]} as Effect;
}

it('keeps a cockpit scrape on its actual panel, then moves it onto the crease of a stronger hit',()=>{
  const {g,buffer}=packedPanel(),before=buffer.array.slice();
  const m=new T.MeshStandardMaterial({name:'paint'});
  const car=new T.Group(),hit=new T.Mesh(g,m),parked=new T.Mesh(g,m);
  hit.position.set(0,.67,-2.25);hit.rotation.y=Math.PI;car.add(hit);
  const marks=new SurfaceImpactMarks(8),scene=new T.Scene();
  scene.add(car,marks.mesh);marks.bindEnvironment(scene,()=>{});
  const matrix=new T.Matrix4();
  try{
    marks.update([crash(1,undefined,.9)],0,()=>car,'vehicle');
    expect(marks.mesh.count).toBe(0);
    marks.update([],.1,()=>car);
    expect(marks.mesh.count).toBe(1);
    marks.mesh.getMatrixAt(0,matrix);
    const scale=new T.Vector3().setFromMatrixScale(matrix);
    expect(scale.x).toBeGreaterThan(1);
    expect(scale.y).toBeLessThan(.15);
    expect(hit.geometry).toBe(g);
    marks.update([crash(2,.25)],.2,()=>car);
    expect(marks.mesh.count).toBe(1);
    expect(hit.geometry).not.toBe(g);expect(parked.geometry).toBe(g);
    expect(hit.geometry.getAttribute('position').array).toBeInstanceOf(Float32Array);
    expect(hit.geometry.getAttribute('normal').array).toBeInstanceOf(Float32Array);
    const ray=new T.Raycaster(new T.Vector3(0,.67,-4),new T.Vector3(0,0,1));
    expect(ray.intersectObject(hit)[0].point.z).toBeCloseTo(-2,4);
    marks.mesh.getMatrixAt(0,matrix);
    expect(matrix.elements[14]).toBeCloseTo(-2.012,2);
    expect(buffer.array).toEqual(before);
    let released=0;
    hit.geometry.addEventListener('dispose',()=>released++);
    marks.update([],.3,()=>undefined);
    expect(hit.geometry).toBe(g);expect(released).toBe(1);
    expect(marks.mesh.count).toBe(0);
  }finally{marks.dispose();g.dispose();m.dispose();}
});

it('folds only a local patch in metres, bounds repeated crushing and skips animated geometry',()=>{
  const g=new T.PlaneGeometry(2,2,40,40),m=new T.MeshBasicMaterial(),mesh=new T.Mesh(g,m);
  const dents=new PanelDents(),point=new T.Vector3(),normal=new T.Vector3(0,0,1);
  try{
    const skinned=new T.SkinnedMesh(g,m);
    expect(dents.dent(skinned,'car',point,normal,.22)).toBe(false);
    mesh.scale.set(1,1,2);mesh.updateMatrixWorld();
    expect(dents.dent(mesh,'car',point,normal,.24)).toBe(true);
    const z=(x:number,y:number)=>mesh.geometry.getAttribute('position').getZ(41*(20-y)+20+x)*2;
    expect(z(0,0)).toBeCloseTo(-.24,5);
    expect(z(0,3)-z(3,0)).toBeGreaterThan(.03);
    expect(z(18,0)).toBe(0);
    for(let i=0;i<4;i++)dents.dent(mesh,'car',new T.Vector3(0,0,z(0,0)),normal,.24);
    expect(z(0,0)).toBeCloseTo(-.29,5);
    const pos=mesh.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++)expect(Math.abs(pos.getZ(i)*2)).toBeLessThan(.29001);
    dents.clear();expect(mesh.geometry).toBe(g);
  }finally{dents.clear();g.dispose();m.dispose();}
});
