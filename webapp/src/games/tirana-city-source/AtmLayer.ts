import * as T from 'three';
import {createAtmBatch} from './atmTerminal';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {ATM_MOUNTS} from './bankServiceData.mjs';

type Viewer={x:number;z:number};
/** One draw on approach only. No source requests, world obstacles or jobs. */
export class AtmLayer{
 private near;
 private mesh?:ReturnType<typeof createAtmBatch>;
 private pose=new T.Object3D();
 private last=-Infinity;
 private dead=false;
 constructor(private group:T.Group,blocked?:(x:number,z:number,r:number)=>boolean){
  this.near=nearbyIndex(ATM_MOUNTS.filter(s=>!blocked?.(s.x,s.z,1.5)));
 }
 update(time:number,viewer?:Viewer,battery=false,force=false){
  if(this.dead||!viewer||(!force&&time>=this.last&&time-this.last<.22))return;
  this.last=time;
  const sites=this.near(viewer,battery?43:82,battery?4:8);
  if(!sites.length){if(this.mesh)this.mesh.visible=false;return;}
  if(!this.mesh){this.mesh=createAtmBatch();this.group.add(this.mesh);}
  this.mesh.visible=true;
  this.mesh.count=0;
  for(const s of sites){
   this.pose.position.set(s.x,groundHeight(s.x,s.z)+.12,s.z);
   this.pose.rotation.y=s.yaw;
   this.pose.updateMatrix();
   this.mesh.setMatrixAt(this.mesh.count++,this.pose.matrix);
  }
  this.mesh.instanceMatrix.needsUpdate=true;
  this.mesh.computeBoundingSphere();
 }
 retire(){this.dead=true;}
 dispose(){
  this.retire();
  if(!this.mesh)return;
  this.mesh.removeFromParent();
  this.mesh.material.map?.dispose();
  this.mesh.material.emissiveMap?.dispose();
  this.mesh.material.dispose();
  this.mesh.geometry.dispose();
  this.mesh.dispose();
  this.mesh=undefined;
 }
}
