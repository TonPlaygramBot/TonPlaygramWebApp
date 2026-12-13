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
