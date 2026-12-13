import {expect,it} from 'vitest';
import * as T from 'three';
import {RiniaGardens} from './RiniaGardens';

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
