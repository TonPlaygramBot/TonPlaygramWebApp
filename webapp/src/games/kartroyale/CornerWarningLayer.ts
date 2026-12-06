import * as T from 'three';
import type {Track} from './simulation.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import {racingCornerWarnings} from './cornerWarnings.mjs';

export function createCornerWarningLayer(track:Track,night:boolean){
 const cues=racingCornerWarnings(track);
 const geometry=new T.BoxGeometry(.62,.012,.19);
 const material=new T.MeshStandardMaterial({roughness:.62,metalness:.1,emissive:0xff8c37,emissiveIntensity:night?.30:.04});
 const mesh=new T.InstancedMesh(geometry,material,cues.length*2),stub=new T.Object3D();
 mesh.name='Flush bend approach markers · visual only';
 for(const [index,c] of cues.entries())for(const leg of [-1,1]){
  const x=c.x+Math.cos(c.yaw)*leg*.13,z=c.z-Math.sin(c.yaw)*leg*.13;
  stub.position.set(x,surfaceHeight(track,x,z)+.143,z);
  stub.rotation.set(0,c.yaw+c.side*leg*.61,0);stub.updateMatrix();
  const i=index*2+Number(leg>0);mesh.setMatrixAt(i,stub.matrix);
  mesh.setColorAt(i,new T.Color(c.near?'#ffd88b':'#fff0d4'));
 }
 mesh.computeBoundingSphere();mesh.receiveShadow=true;return mesh;
}
