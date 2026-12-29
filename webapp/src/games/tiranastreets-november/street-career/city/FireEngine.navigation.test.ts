// @vitest-environment node
import {test,expect} from 'vitest';
import * as T from 'three';
import {FireEngine} from './FireEngine';

test('the engine streams as two instance batches, a light and a hose, releasing all resources',()=>{
  const scene=new T.Scene(),engine=new FireEngine(scene);
  const [group,stream]=scene.children as [T.Group,T.Points];
  const [body,wheels,light]=group.children as [T.InstancedMesh,T.InstancedMesh,T.Mesh];
  expect(group.children.length).toBe(3);
  expect(body.count).toBeLessThanOrEqual(body.instanceMatrix.count);
  expect(wheels.count).toBe(8);
  const pose={x:1521,z:431,heading:.7,spray:0};
  engine.update(pose,0,true);
  expect(group.position.x).toBe(pose.x);
  expect(group.rotation.y).toBe(pose.heading);
  expect(stream.visible).toBe(false);
  const pos=stream.geometry.getAttribute('position');
  engine.update({...pose,target:{x:1525,y:1,z:429},spray:.8},1,true);
  expect(stream.visible).toBe(true);
  expect(pos.array.every(Number.isFinite)).toBe(true);
  expect(pos.count).toBe(96);
  engine.update(undefined,2,true);
  expect(group.visible||stream.visible).toBe(false);
  const released=new Set();
  for(const o of [body,wheels,light,stream])o.geometry.addEventListener('dispose',()=>released.add(o));
  engine.dispose();
  expect(scene.children.length).toBe(0);
  expect(released.size).toBe(4);
});
