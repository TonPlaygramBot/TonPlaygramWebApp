import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {MAPPED_CYCLING} from '../tirana-city-source/registry.mjs';
import {pavementHeight} from '../tiranastreets/shared/streetLayout.mjs';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {BOULEVARD_PLANTER_REFERENCE as reference,boulevardPlanterPlacements} from './boulevardPlanters.mjs';

function trough() {
  const {length:w,depth:d,height:h}=reference;
  const shape=new T.Shape().moveTo(-w/2,-d/2).lineTo(w/2,-d/2).lineTo(w/2,d/2).lineTo(-w/2,d/2).closePath();
  shape.holes.push(new T.Path().moveTo(-w/2+.075,-d/2+.065).lineTo(-w/2+.075,d/2-.065)
    .lineTo(w/2-.075,d/2-.065).lineTo(w/2-.075,-d/2+.065).closePath());
  return new T.ExtrudeGeometry(shape,{depth:h-.054,steps:1,bevelEnabled:true,bevelSegments:1,bevelThickness:.018,bevelSize:.018})
    .rotateX(-Math.PI/2).translate(0,.025,0);
}

function foliage() {
  const parts:T.BufferGeometry[]=[];
  const put=(g:T.BufferGeometry,color:number)=>{
    const c=new T.Color(color),v=g.getAttribute('position');
    const rgb=new Float32Array(v.count*3);
    for(let i=0;i<v.count;i++)c.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  };
  put(new T.BoxGeometry(1.255,.045,.376).toNonIndexed().translate(0,.385,0),0x514634);
  for(let i=0;i<15;i++){
    const x=(i%8-3.5)*.147,z=(i%2?.102:-.099)+.024*Math.sin(i*5),h=.52+(i%4)*.024;
    put(new T.IcosahedronGeometry(1,0).scale(.115,.073,.101).translate(x,h-.051,z),
      [0x506333,0x677440,0x41552b][i%3]);
    put(new T.IcosahedronGeometry(1,0).scale(.039,.027,.038).translate(x+.022,h+.005,z),
      [0xc74f45,0xebb162,0xdd7b58,0xc45863][i%4]);
  }
  const merged=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return merged;
}

export class BoulevardPlanterLayer {
  readonly group=new T.Group();
  private meshes:T.InstancedMesh[]=[];
  private retired=false;
  constructor(world:typeof WORLD,options:StreetDetailOptions={}) {
    this.group.name='Tirana: Dëshmorët e Kombit flower troughs';
    const entries=boulevardPlanterPlacements(world.roads,MAPPED_CYCLING.segments,
      options.track?ribbonExclusion(options.track):undefined);
    this.group.userData={reference,count:entries.length,accuracy:'Original model, approximate curb placement'};
    this.group.visible=false;
    if(!entries.length)return;
    const planting=foliage();
    for (const [g,m] of [
      [trough(),new T.MeshStandardMaterial({color:0xd8cbb2,roughness:.96})],
      [planting,new T.MeshStandardMaterial({vertexColors:true,roughness:.93})]
    ] as const) {
      const batch=new T.InstancedMesh(g,m,entries.length);
      const dummy=new T.Object3D();
      for (const [i,p] of entries.entries()) {
        dummy.position.set(p.x,groundHeight(p.x,p.z)+pavementHeight(p.x,p.z)-.01,p.z);
        dummy.rotation.y=p.yaw;
        dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);
      }
      batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();
      batch.receiveShadow=true;this.meshes.push(batch);this.group.add(batch);
    }
  }
  update(viewer?:{x:number;z:number},battery=false) {
    if(this.retired||!viewer||!this.meshes.length)return;
    this.group.visible=Math.hypot(viewer.x-63,viewer.z-321)<(battery?85:145);
  }
  retire(){this.retired=true;this.group.visible=false;}
  dispose(){
    this.retire();
    for(const mesh of this.meshes){mesh.geometry.dispose();(mesh.material as T.Material).dispose();mesh.dispose();}
    this.meshes=[];this.group.clear();this.group.removeFromParent();
  }
}
