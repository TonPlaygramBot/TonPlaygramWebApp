import * as T from 'three';
import { boostPads } from './arcadeRules.mjs';
import type { Track } from './simulation.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';

/** Paint-style boost chevrons and short edge markings. Asphalt remains visible
 * underneath; there is no slab that looks like an unexplained blue puddle. */
export function createBoostPadLayer(track:Track){
  const group=new T.Group();group.name='Race boost strips';
  const pads=boostPads(track),geometry=new T.BoxGeometry(1,.012,1);
  const edges=new T.InstancedMesh(geometry,
    new T.MeshStandardMaterial({color:'#a97930',roughness:.78}),pads.length*2);
  const arrows=new T.InstancedMesh(geometry,
    new T.MeshStandardMaterial({color:'#e6bd62',emissive:'#bd842f',emissiveIntensity:.18,roughness:.76}),pads.length*6);
  edges.name='Warm boost edge markers';arrows.name='Warm boost chevrons';
  const frame=new T.Object3D(),piece=new T.Object3D(),matrix=new T.Matrix4();
  pads.forEach((pad,i)=>{
    const s=Math.sin(pad.yaw),c=Math.cos(pad.yaw);
    const slope=(surfaceHeight(track,pad.x+s*3,pad.z+c*3)-surfaceHeight(track,pad.x-s*3,pad.z-c*3))/6;
    frame.position.set(pad.x,ROAD_SURFACE_Y+.012+surfaceHeight(track,pad.x,pad.z),pad.z);
    frame.rotation.set(-Math.atan(slope),pad.yaw,0,'YXZ');frame.updateMatrix();
    for(let side=0;side<2;side++){
      const sign=side?1:-1;
      piece.position.set(sign*pad.width*.48,0,0);
      piece.scale.set(.08,1,pad.length*.9);piece.rotation.y=0;piece.updateMatrix();
      edges.setMatrixAt(i*2+side,matrix.multiplyMatrices(frame.matrix,piece.matrix));
      for(let row=0;row<3;row++){
        piece.scale.set(pad.width*.42,1,.18);piece.rotation.y=sign*.38;
        piece.position.set(sign*pad.width*.19,0,-1.7+row*1.6);piece.updateMatrix();
        arrows.setMatrixAt(i*6+row*2+side,matrix.multiplyMatrices(frame.matrix,piece.matrix));
      }
    }
  });
  edges.computeBoundingSphere();arrows.computeBoundingSphere();group.add(edges,arrows);
  return group;
}
