// @vitest-environment node
import {expect, it} from 'vitest';
import {BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Group, Mesh, Uint32BufferAttribute} from 'three';
import {load} from '../../../../scripts/vehicle-wheels/loadAsset.mjs';
import {collectRollingWheels, prepareModelWheels, rollWheels} from '../rollingWheels';
import {CareerRoadModels, packRoadIndices} from './CareerRoadModels';

it('narrows only pristine indices, leaving the WebGL primitive restart boundary intact', () => {
  const root=new Group();
  function part(last:number) {
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute((last+1)*3,3));
    geometry.setIndex(new Uint32BufferAttribute([1,0,last],1));
    root.add(new Mesh(geometry));
    return geometry;
  }
  const small=part(65534), large=part(65535), restart=part(42), dynamic=part(9), dirty=part(8);
  restart.index!.setX(2,65535);
  dynamic.index!.setUsage(DynamicDrawUsage);
  dirty.index!.needsUpdate=true;
  const vertices=small.attributes.position;
  packRoadIndices(root);
  expect(small.attributes.position).toBe(vertices);
  expect(small.index!.array).toEqual(new Uint16Array([1,0,65534]));
  for(const other of [large,restart,dynamic,dirty])expect(other.index!.array).toBeInstanceOf(Uint32Array);
  const packed=small.index;
  packRoadIndices(root);
  expect(small.index).toBe(packed);
});

it('shares a prepared Mercedes between sedan and taxi but not transforms or wheel motion',async()=>{
  const url=new URL('../../../../public/assets/tirana-streets/vehicle-collection/benz.glb',import.meta.url);
  const cache=new CareerRoadModels();
  expect(cache.reuse(url.href)).toBeUndefined();
  const sedan=await load(url);
  prepareModelWheels(sedan,'benz');
  const original:Mesh[]=[];
  sedan.traverse((o:Mesh)=>{if(o.isMesh)original.push(o);});
  const indices=original.map(m=>m.geometry.index?.array);
  cache.remember(url.href,sedan);
  const taxi=cache.reuse(url.href)!;
  let i=0;
  taxi.traverse(o=>{
    if(!(o instanceof Mesh))return;
    expect(o).not.toBe(original[i]);
    expect(o.geometry).toBe(original[i].geometry);
    expect(o.material).toBe(original[i].material);
    const src=indices[i++], out=o.geometry.index?.array;
    if(src && out && src!==out) {
      expect(out.length).toBe(src.length);
      expect(out.every((x,j)=>x===src[j])).toBe(true);
    }
  });
  expect(i).toBeGreaterThan(0);
  expect(i).toBe(original.length);
  const a=collectRollingWheels(sedan),b=collectRollingWheels(taxi);
  expect(b).toHaveLength(4);
  rollWheels(b,-5,.02);
  b.find(w=>w.steer)!.steer!.rotation.y=.42;
  expect(a.every(w=>w.angle===0 && w.pivot.quaternion.equals(w.rest) && !w.steer?.rotation.y)).toBe(true);
  expect(b.every(w=>w.angle!==0 && !w.pivot.quaternion.equals(w.rest))).toBe(true);
  expect(cache.reuse('different.glb')).toBeUndefined();
  expect(new CareerRoadModels().reuse(url.href)).toBeUndefined();
});

it('caches rigid local matrices without locking wheel, door or cabin motion',()=>{
  const car=new Group(), axle=new Group();
  axle.userData.rollingWheel={axis:[1,0,0],radius:.39};
  const rim=new Mesh(), door=new Mesh(), steering=new Mesh(), glass=new Mesh();
  rim.position.set(.02,.03,.04);
  door.name='BodyDoorLColor1';
  steering.name='InteriorSteeringCylinder';
  glass.position.set(0,.6,.02);
  axle.add(rim);
  door.add(glass);
  car.add(axle,door,steering);
  const reference=car.clone();
  const cache=new CareerRoadModels();
  cache.remember('car',car);
  const instance=cache.reuse('car')!;
  expect(instance.children[0].children[0].matrixAutoUpdate).toBe(false);
  expect(instance.children[1].children[0].matrixAutoUpdate).toBe(false);
  for(const frame of [0,1,2,3]){
    const snapshots=[reference,instance].map(actor=>{
      actor.position.x=frame*2;
      actor.rotation.y=frame*.1;
      rollWheels(collectRollingWheels(actor),9,1/60);
      actor.getObjectByName(door.name)!.rotation.y=.4*frame;
      actor.getObjectByName(steering.name)!.rotation.z=-.1*frame;
      actor.updateMatrixWorld(true);
      const matrices:number[][]=[];
      actor.traverse(node=>matrices.push(node.matrixWorld.toArray()));
      return matrices;
    });
    expect(snapshots[1]).toEqual(snapshots[0]);
  }
});
