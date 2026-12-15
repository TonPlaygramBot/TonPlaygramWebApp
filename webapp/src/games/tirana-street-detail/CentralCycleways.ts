import * as T from 'three';
import {CellWorkQueue} from '../tirana-neighbourhood/cellWorkQueue.mjs';
import {runCityWork} from '../tiranastreets/renderSettings';
import {TRANSIT_SITES} from '../tirana-street-life/transitSites';
import {buildCyclePath,cycleContext,cyclePaths,pathDistance,type CycleContext,type CyclePath} from './centralCycleways.mjs';
import type {RoadDetails} from './roadDetailCore.mjs';

type Viewer={x:number;z:number};
type Blocked=(x:number,z:number,pad:number)=>boolean;

// One 20 m repeat per travel pattern. Increasing V follows OSM way order.
// Canvas textures flip vertically, so the upward arrow is on the right.
function finish(twoWay:boolean){
 const canvas=document.createElement('canvas');
 canvas.width=128;canvas.height=1024;
 const c=canvas.getContext('2d');
 const material=new T.MeshStandardMaterial({color:0x476450,roughness:.94});
 if(!c)return material;
 const shade=c.createLinearGradient(0,0,128,0);
 shade.addColorStop(0,'#384e43');shade.addColorStop(.37,'#527263');
 shade.addColorStop(.76,'#4a6b59');shade.addColorStop(1,'#394d42');
 c.fillStyle=shade;c.fillRect(0,0,128,1024);
 c.fillStyle=c.strokeStyle='#edeade';
 for(const x of [3,121])c.fillRect(x,0,4,1024);
 if(twoWay)for(let y=0;y<1024;y+=128)c.fillRect(62,y+38,4,54);
 const stencil=(x:number,angle:number)=>{
  c.save();c.translate(x,512);c.rotate(angle);
  if(!twoWay)c.scale(1.38,1);
  c.lineJoin='round';c.lineCap='round';c.lineWidth=3.5;
  c.beginPath();c.moveTo(0,-39);c.lineTo(0,-86);c.moveTo(-11,-69);c.lineTo(0,-86);c.lineTo(11,-69);c.stroke();
  for(const dx of [-15,15]){c.beginPath();c.ellipse(dx,16,8.5,14,0,0,2*Math.PI);c.stroke();}
  c.beginPath();c.moveTo(-15,16);c.lineTo(-5,-10);c.lineTo(1,16);c.closePath();
  c.lineTo(11,-5);c.lineTo(15,16);c.moveTo(11,-5);c.lineTo(9,-16);c.lineTo(16,-16);
  c.moveTo(-10,-15);c.lineTo(-3,-15);c.stroke();c.restore();
 };
 if(twoWay){stencil(95,0);stencil(33,Math.PI);}else stencil(64,0);
 // Subtle stable aggregate and chips, shared between all paths.
 let seed=270;
 for(let i=0;i<8500;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  c.fillStyle=i%3?'#14242332':'#ecf4db28';
  c.fillRect(seed%128,(seed>>>15)%1024,1,1);
 }
 const texture=new T.CanvasTexture(canvas);
 texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;texture.colorSpace=T.SRGBColorSpace;
 material.color.set(0xffffff);material.map=texture;
 return material;
}

// Bevelled precast edging. The long axis is scaled to fit each available
// gap, so ends never overlap on bends. A buried skirt seats it in the verge.
function edging(){
 const shape=new T.Shape();
 shape.moveTo(-.09,-.045);shape.lineTo(-.09,.04);shape.lineTo(-.062,.067);
 shape.lineTo(.062,.067);shape.lineTo(.09,.04);shape.lineTo(.09,-.045);shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
 g.clearGroups();
 const p=g.getAttribute('position'),colors=new T.BufferAttribute(new Float32Array(p.count*3),3);
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),value=y<0?.13:y<.06?.34:.61;
  colors.setXYZ(i,value,value*.96,value*.86);
 }
 return g.setAttribute('color',colors);
}

export class CentralCycleways {
 readonly group=new T.Group();
 private readonly paths:CyclePath[];
 private readonly jobs=new CellWorkQueue();
 private readonly loaded=new Map<CyclePath,T.Group>();
 private readonly materials=new Map<boolean,T.MeshStandardMaterial>();
 private context?:CycleContext;
 private retired=false;
 private kerb?:T.BufferGeometry;
 private concrete?:T.MeshStandardMaterial;
 constructor(private world:object,private details:RoadDetails,private blocked?:Blocked,private roadY=.09){
  this.paths=cyclePaths(details.sideTracks?.length?[...details.cycles,...details.sideTracks]:details.cycles);
  this.group.name='Tirana: surveyed cycle paths';
 }
 private *prepare(){
  this.context=yield* cycleContext(this.world,this.paths,this.details.decals,TRANSIT_SITES,this.details.cycles);
 }
 private *build(path:CyclePath){
  if(!this.context)return;
  const plan=yield* buildCyclePath(path,this.context,this.blocked,this.roadY);
  const root=new T.Group();root.name=path.way;
  root.userData={twoWay:path.twoWay,tiles:plan.tiles,gaps:plan.skipped,kerbs:plan.kerbs.length};
  if(plan.positions.length){
   if(!this.materials.has(path.twoWay))this.materials.set(path.twoWay,finish(path.twoWay));
   yield;
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(plan.positions,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(plan.uv,2));g.computeVertexNormals();
   const surface=new T.Mesh(g,this.materials.get(path.twoWay));
   surface.receiveShadow=true;surface.name='Asphalt and directional paint';root.add(surface);
  }
  if(plan.kerbs.length){
   this.kerb??=edging();this.concrete??=new T.MeshStandardMaterial({vertexColors:true,roughness:.9});
   const edges=new T.InstancedMesh(this.kerb,this.concrete,plan.kerbs.length);
   const dummy=new T.Object3D();
   plan.kerbs.forEach((p,i)=>{
    dummy.position.set(p.x,p.y,p.z);dummy.rotation.y=p.yaw;dummy.scale.z=p.length;
    dummy.updateMatrix();edges.setMatrixAt(i,dummy.matrix);
   });
   edges.name='Interrupted verge edging';edges.receiveShadow=true;root.add(edges);
  }
  this.loaded.set(path,root);this.group.add(root);
 }
 select(viewer:Viewer,battery:boolean){
  if(this.retired)return;
  const radius=battery?115:230;
  const distances=new Map<CyclePath,number>();
  for(const path of this.paths){
   const distance=pathDistance(path,viewer,radius),group=this.loaded.get(path);
   if(group)group.visible=distance<radius;
   else if(distance<radius)distances.set(path,distance);
  }
  const paths=Array.from(distances.keys()).sort((a,b)=>distances.get(a)!-distances.get(b)!);
  const tasks=paths.map(path=>({key:path.way,create:()=>this.build(path)}));
  if(paths.length&&!this.context)tasks.unshift({key:'context',create:()=>this.prepare()});
  this.jobs.sync(tasks);
 }
 advance(battery:boolean){if(this.jobs.length)runCityWork(this.jobs,battery);}
 dispose(){
  if(this.retired)return;
  this.retired=true;this.jobs.dispose();this.context=undefined;this.loaded.clear();
  this.group.traverse(o=>{
   if(o instanceof T.InstancedMesh)o.dispose();
   else if(o instanceof T.Mesh)o.geometry.dispose();
  });
  this.group.clear();this.group.removeFromParent();
  this.kerb?.dispose();this.concrete?.dispose();
  for(const material of this.materials.values()){material.map?.dispose();material.dispose();}
  this.materials.clear();
 }
}
