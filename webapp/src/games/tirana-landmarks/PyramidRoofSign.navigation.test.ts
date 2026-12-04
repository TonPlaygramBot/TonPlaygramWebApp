import * as T from 'three';
import {expect,it} from 'vitest';
import {pyramidRoofSign,PYRAMID_TPG_ICON} from './PyramidRoofSign';
it('uses the project emblem on four upright, outward-facing surfaces with shared geometry',()=>{
 expect(PYRAMID_TPG_ICON).toContain('file_00000000efd081f78539cff614489f91');
 const icon=new T.Texture();
 const sign=pyramidRoofSign(icon),faces=sign.children.slice(2) as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>[];
 expect(faces).toHaveLength(4);
 expect(new Set(faces.map(f=>f.geometry)).size).toBe(1);
 expect(new Set(faces.map(f=>f.material)).size).toBe(1);
 for(let i=0;i<4;i++){
  const f=faces[i],outward=new T.Vector3(0,0,1).applyQuaternion(f.quaternion);
  expect(outward.dot(new T.Vector3(f.position.x,0,f.position.z).normalize())).toBeCloseTo(1);
  expect(f.rotation.x).toBe(0);expect(f.rotation.z).toBe(0);
  expect(f.material.depthTest).toBe(true);
  expect(f.material.map).toBe(icon);
 }
});
