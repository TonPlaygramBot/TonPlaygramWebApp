// @vitest-environment node
import {test,expect} from 'vitest';
import * as T from 'three';
import {PyramidCrown} from './PyramidCrown';

test('Piramida has two unobstructed faces, a dimmable rim and no second concrete texture',()=>{
 const tile=new T.Texture();
 let freed=false;
 tile.addEventListener('dispose',()=>{freed=true;});
 const crown=new PyramidCrown({x:0,z:0,yaw:.19,groundY:.12},tile);
 const scene=new T.Scene();scene.add(crown.group);
 const [steps,rotor]=crown.group.children as [T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>,T.Group];
 expect(steps.material.map).toBe(tile);
 expect(steps.material.bumpMap).toBe(tile);
 expect(steps.geometry.getAttribute('uv').count).toBe(steps.geometry.getAttribute('position').count);
 const [post,rim,face,reverse]=rotor.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
 post.geometry.computeBoundingBox();face.geometry.computeBoundingBox();rim.geometry.computeBoundingBox();
 const tip=post.geometry.boundingBox!.max.y+post.position.y;
 expect(tip).toBeLessThan(face.geometry.boundingBox!.min.y);
 expect(tip).toBeGreaterThan(rim.geometry.boundingBox!.min.y);
 expect(reverse.rotation.y).toBe(Math.PI);
 const here={x:1,z:0};
 crown.update(here,1,0,false);
 const day=rim.material.emissiveIntensity,angle=rotor.rotation.y;
 crown.update(here,2,1,false);
 expect(rim.material.emissiveIntensity).toBeGreaterThan(day);
 expect(rotor.rotation.y).not.toBe(angle);
 crown.update(here,4,1,true);
 const fixed=rotor.rotation.y;
 crown.update(here,9,1,true);expect(rotor.rotation.y).toBe(fixed);
 crown.update({x:280,z:0},10,1,true);expect(crown.group.visible).toBe(false);
 crown.dispose();expect(scene.children.length).toBe(0);expect(freed).toBe(false);
 tile.dispose();
});
