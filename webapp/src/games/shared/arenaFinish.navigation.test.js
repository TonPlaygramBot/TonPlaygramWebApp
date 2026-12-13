import {expect,test} from 'vitest';
import * as THREE from 'three';
import {arenaFinish} from './arenaFinish.js';

test('floor and trim share a bounded score response without repainting the brand maps',()=>{
  const finish=arenaFinish(THREE,[1.36,2.85]);
  const floorMap=new THREE.Texture(),banner=new THREE.Texture();
  const floor=finish.floor(floorMap), trim=finish.architecture(banner);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.basic.vertexShader};
  trim.onBeforeCompile(shader);
  try{
    const {celebration,tableHalf,parquet}=floor.uniforms;
    expect(shader.uniforms.celebration).toBe(celebration);
    expect(tableHalf.value.toArray()).toEqual([.68,1.425]);
    expect(parquet.value).toBe(floorMap);
    expect(trim.map).toBe(banner);
    const vector=celebration.value;
    for(const age of [-1,0,.2,.7,1.4,2.8,2.9,4,NaN]){
      finish.update(age);
      expect(celebration.value).toBe(vector);
      if(age>0 && age<2.9){
        expect(Math.hypot(vector.x,vector.y)).toBeCloseTo(1);
        expect(vector.z).toBeGreaterThan(0);
        expect(vector.z).toBeLessThanOrEqual(1);
      } else expect(vector.length()).toBe(0);
    }
    expect(floorMap.version).toBe(0);
    expect(banner.version).toBe(0);
  } finally {floor.dispose();trim.dispose();floorMap.dispose();banner.dispose();}
});

test('missing canvas and non-finite table sizes leave the floor renderable',()=>{
  const finish=arenaFinish(THREE,[NaN,0]);
  const plain=finish.floor(null),map=new THREE.Texture(),floor=finish.floor(map);
  expect(plain.isMeshBasicMaterial).toBe(true);
  expect(floor.uniforms.tableHalf.value.toArray()).toEqual([.5,.5]);
  plain.dispose(); map.dispose(); floor.dispose();
});
