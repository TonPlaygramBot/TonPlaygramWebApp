import {test,expect} from 'vitest';
import {Camera,Mesh,Scene} from 'three';
import {DispatchMarker} from './DispatchMarker';

test('courier badge follows the validated anchor, reuses its meshes and retires all materials and geometries',()=>{
  const marker=new DispatchMarker(),camera=new Camera(),scene=new Scene();
  scene.add(marker.group);
  const parts=[];
  marker.group.traverse(node=>{if(node instanceof Mesh)parts.push(node);});
  expect(parts).toHaveLength(3);
  expect(parts.every(part=>part.material.depthTest)).toBe(true);
  const disposed=new Set();
  const geometries=new Set();
  const point={x:38,y:3.9,z:-22};
  for(const state of ['idle','blocked','ready','idle']){
    marker.update({id:'drop',point,ready:state==='ready',hint:'',blocked:state==='blocked'},camera);
    expect(marker.group.position.toArray()).toEqual([point.x,point.y,point.z]);
    for(const part of parts){
      geometries.add(part.geometry);
      for(const item of [part.geometry,part.material])item.addEventListener('dispose',()=>disposed.add(item));
    }
  }
  expect(geometries.size).toBe(5);
  marker.update(undefined,camera);
  expect(marker.group.visible).toBe(false);
  marker.dispose();
  expect(scene.children).toHaveLength(0);
  expect(disposed.size).toBe(7);
});

test('one shared parcel batch follows the live order count and swaps to the return desk',()=>{
  const marker=new DispatchMarker(),camera=new Camera();
  const view={id:'job',point:{x:1,y:2,z:3},ready:false,blocked:false,hint:'',desk:'collect',packages:5};
  marker.update(view,camera);
  const parcels=marker.group.children.find(object=>object.isInstancedMesh);
  const initial=parcels.count;
  expect(initial).toBeGreaterThan(0);
  expect(initial).toBeLessThanOrEqual(parcels.instanceMatrix.count);
  const version=parcels.instanceMatrix.version;
  marker.update(view,camera);
  expect(parcels.instanceMatrix.version).toBe(version);
  marker.update({...view,desk:'deliver',packages:3},camera);
  expect(parcels.count).toBeLessThan(initial);
  marker.update({...view,desk:'return',packages:0},camera);
  expect(parcels.count).toBeGreaterThan(0);
  expect(parcels.boundingSphere.radius).toBeLessThan(1);
  marker.update({...view,blocked:true},camera);
  expect(parcels.visible).toBe(false);
  marker.update({...view,desk:undefined},camera);
  expect(parcels.visible).toBe(false);
  const events=[];
  for(const target of [parcels,parcels.geometry,parcels.material])target.addEventListener('dispose',()=>events.push(target));
  marker.dispose();
  expect(events.length).toBe(3);
  expect(parcels.parent).toBeNull();
});
