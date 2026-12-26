import {expect,it} from 'vitest';
import * as T from 'three';
import {flushParkGroundCover} from './ParkGroundCover';
it('uploads exact active matrix and color prefix and preserves instance values and bounds',()=>{
 const g=new T.BoxGeometry(),m=new T.MeshStandardMaterial(),mesh=new T.InstancedMesh(g,m,1550);
 for(let i=0;i<6;i++){mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(i,0,-i));mesh.setColorAt(i,new T.Color(0x887744));}
 const before=Array.from(mesh.instanceMatrix.array),colors=Array.from(mesh.instanceColor!.array);
 flushParkGroundCover(mesh,6);
 expect(mesh.count).toBe(6);expect(mesh.visible).toBe(true);
 expect(mesh.instanceMatrix.updateRanges).toEqual([{start:0,count:96}]);
 expect(mesh.instanceColor!.updateRanges).toEqual([{start:0,count:18}]);
 expect(mesh.instanceMatrix.array).toEqual(new Float32Array(before));
 expect(mesh.instanceColor!.array).toEqual(new Float32Array(colors));
 const bounds=mesh.boundingSphere!.clone();
 mesh.computeBoundingSphere();expect(mesh.boundingSphere!.equals(bounds)).toBe(true);
 mesh.dispose();g.dispose();m.dispose();
});
it('skips hidden zero-count writes, resets stale ranges and safely grows on re-entry',()=>{
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),20);
 mesh.setMatrixAt(0,new T.Matrix4());mesh.setColorAt(0,new T.Color(0x888888));flushParkGroundCover(mesh,1);
 const v=mesh.instanceMatrix.version,c=mesh.instanceColor!.version;
 flushParkGroundCover(mesh,0);
 expect(mesh.visible).toBe(false);expect(mesh.count).toBe(0);
 expect(mesh.instanceMatrix.updateRanges).toEqual([]);expect(mesh.instanceColor!.updateRanges).toEqual([]);
 expect(mesh.instanceMatrix.version).toBe(v);expect(mesh.instanceColor!.version).toBe(c);
 for(let i=0;i<7;i++){mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(i,0,0));mesh.setColorAt(i,new T.Color(0xaabb44))}
 flushParkGroundCover(mesh,7);expect(mesh.visible).toBe(true);
 expect(mesh.instanceMatrix.updateRanges).toEqual([{start:0,count:112}]);
 expect(mesh.instanceColor!.updateRanges).toEqual([{start:0,count:21}]);
 expect(mesh.instanceMatrix.version).toBe(v+1);expect(mesh.instanceColor!.version).toBe(c+1);
 mesh.dispose();mesh.geometry.dispose();(mesh.material as T.Material).dispose();
});
it('supports untouched models with no instance color attribute',()=>{
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),8);
 expect(mesh.instanceColor).toBeNull();flushParkGroundCover(mesh,1);
 expect(mesh.instanceMatrix.updateRanges).toEqual([{start:0,count:16}]);expect(mesh.instanceColor).toBeNull();
 mesh.dispose();mesh.geometry.dispose();(mesh.material as T.Material).dispose();
});
