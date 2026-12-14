import * as T from 'three';
import type {Track,Racer} from './simulation.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import {visitSprintLine,type SprintGuide} from './sprintGuidance.mjs';
import {MAX_LINE_MARKERS,visitDrivingLine,type LineMode,type LineCue,type LineStation} from './drivingLine.mjs';

// One instance per chevron. The dark border and additional crossbar on
// braking cues make the path readable on pale roads and without relying on hue.
function arrow(){
 const geometry=new T.BufferGeometry(),points:number[]=[],colours:number[]=[];
 const quad=(x1:number,z1:number,x2:number,z2:number,depth:number,tone:number,y:number)=>{
  const vertices=[[x1,z1],[x2,z2],[x2,z2-depth],[x1,z1-depth]];
  for(const i of [0,1,2,0,2,3]){
   points.push(vertices[i][0],y,vertices[i][1]);colours.push(tone,tone,tone);
  }
 };
 for(const side of [-1,1]){
  quad(side*.78,-.08,0,.88,.67,.06,0);
  quad(side*.66,-.085,0,.725,.39,1,.004);
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 return geometry;
}

const paint={follow:new T.Color('#63ecff'),lift:new T.Color('#ffd158'),brake:new T.Color('#ff5749')};
export class DrivingLineLayer {
 readonly mesh=new T.InstancedMesh(arrow(),new T.MeshBasicMaterial({
  vertexColors:true,side:T.DoubleSide,toneMapped:false
 }),MAX_LINE_MARKERS*2);
 private readonly helper=new T.Object3D();
 private readonly tint=new T.Color();

 constructor(private readonly track:Track){
  this.mesh.name='Racing line · local circuit';
  this.mesh.count=0;this.mesh.visible=false;
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  this.mesh.setColorAt(0,paint.follow);
  this.mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
  // The visibility window follows the kart, independently of geometry bounds.
  this.mesh.frustumCulled=false;
 }
 private draw=(station:Pick<LineStation,'x'|'z'|'yaw'>,ahead:number,action:LineCue,range:number)=>{
  const {x,z,yaw}=station;
  const o=this.helper;
  o.position.set(x,surfaceHeight(this.track,x,z)+ROAD_SURFACE_Y+.038,z);
  o.rotation.set(0,yaw,0);
  const size=Math.min(1,Math.max(.22,(range-ahead)/9));
  const brake=action==='brake';
  o.scale.set(size,1,brake?size*.72:size);
  this.tint.copy(paint[action]);
  this.stamp();
  if(brake){
   o.position.x-=Math.sin(yaw)*.78*size;
   o.position.z-=Math.cos(yaw)*.78*size;
   this.stamp();
  }
 };
 private stamp(){
  const index=this.mesh.count++;
  this.helper.updateMatrix();
  this.mesh.setMatrixAt(index,this.helper.matrix);
  this.mesh.setColorAt(index,this.tint);
 }
 update(racer:Racer,mode:LineMode,sprint?:SprintGuide|null){
  this.mesh.count=0;
  // A null sprint guide means both branches are open, or the driver
  // needs to rejoin. Never fall back to closing the course at that point.
  const cue=sprint===undefined?visitDrivingLine(this.track,racer,mode,this.draw):
    visitSprintLine(sprint,racer,mode,this.draw);
  this.mesh.visible=this.mesh.count>0;
  if(this.mesh.visible){
   this.mesh.instanceMatrix.needsUpdate=true;
   this.mesh.instanceColor!.needsUpdate=true;
  }
  return cue;
 }
 dispose(){
  this.mesh.removeFromParent();
  this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();
 }
}
