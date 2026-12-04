import * as T from 'three';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {SELITE_RAIL_CENTRE,SELITE_RAIL_WAY,selitePanelParts,seliteRailingPanels} from './seliteStreetRailing.mjs';

export class SeliteStreetRailing {
 readonly group=new T.Group();
 private mesh?:T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
 private checked=false;
 private dead=false;
 constructor(private world:typeof WORLD, private blocked?:(x:number,z:number,pad:number)=>boolean){
  this.group.name='Tirana: Selitë public green railing';
  this.group.userData={osmWay:SELITE_RAIL_WAY,visualOnly:true};
  this.group.visible=false;
 }
 private load(){
  this.checked=true;
  const panels=seliteRailingPanels(this.world,this.blocked);
  if(!panels.length)return;
  const records=panels.flatMap(p=>selitePanelParts(p.length,p.terminal).map(part=>({p,part})));
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({metalness:.48,roughness:.62}),records.length);
  const dummy=new T.Object3D();
  mesh.position.set(SELITE_RAIL_CENTRE[0],0,SELITE_RAIL_CENTRE[1]);
  records.forEach(({p,part},i)=>{
   const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1];
   const t=part.x/p.length,x=p.a[0]+dx*t,z=p.a[1]+dz*t;
   dummy.position.set(x-SELITE_RAIL_CENTRE[0],groundHeight(x,z)+.025+part.y,z-SELITE_RAIL_CENTRE[1]);
   dummy.rotation.set(0,-Math.atan2(dz,dx),part.r,'YXZ');
   dummy.scale.set(part.w,part.h,part.d);
   dummy.updateMatrix();
   mesh.setMatrixAt(i,dummy.matrix);
   mesh.setColorAt(i,new T.Color(part.tint));
  });
  mesh.computeBoundingSphere();
  mesh.receiveShadow=true;
  this.group.add(mesh);
  this.mesh=mesh;
 }
 update(viewer:{x:number;z:number},battery=false){
  if(this.dead||!Number.isFinite(viewer.x)||!Number.isFinite(viewer.z))return;
  const dist=Math.hypot(viewer.x-SELITE_RAIL_CENTRE[0],viewer.z-SELITE_RAIL_CENTRE[1]);
  if(!this.checked&&dist<170)this.load();
  this.group.visible=!!this.mesh&&dist<(battery?74:132);
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  if(this.mesh){this.mesh.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();}
  this.group.clear().removeFromParent();
 }
}
