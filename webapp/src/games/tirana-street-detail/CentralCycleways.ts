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
function finish(twoWay:boolean,neutral=false,shared=false){
 const canvas=document.createElement('canvas');
 canvas.width=128;canvas.height=1024;
 const c=canvas.getContext('2d');
 const material=new T.MeshStandardMaterial({color:neutral?0x454647:0x476450,roughness:.94});
 if(!c)return material;
 const shade=c.createLinearGradient(0,0,128,0);
 shade.addColorStop(0,neutral?'#363638':'#384e43');shade.addColorStop(.37,neutral?'#494a4c':'#527263');
 shade.addColorStop(.76,neutral?'#424345':'#4a6b59');shade.addColorStop(1,neutral?'#343537':'#394d42');
 c.fillStyle=shade;c.fillRect(0,0,128,1024);
 c.fillStyle=c.strokeStyle='#edeade';
 for(const x of [3,121])c.fillRect(x,0,4,1024);
 if(twoWay&&!shared)for(let y=0;y<1024;y+=128)c.fillRect(62,y+38,4,54);
 const stencil=(x:number,angle:number)=>{
  c.save();c.translate(x,512);c.rotate(angle);
  if(!twoWay)c.scale(1.38,1);
  c.lineJoin='round';c.lineCap='round';c.lineWidth=3.5;
  if(!shared){c.beginPath();c.moveTo(0,-39);c.lineTo(0,-86);c.moveTo(-11,-69);c.lineTo(0,-86);c.lineTo(11,-69);c.stroke();}
  for(const dx of [-15,15]){c.beginPath();c.ellipse(dx,16,8.5,14,0,0,2*Math.PI);c.stroke();}
  c.beginPath();c.moveTo(-15,16);c.lineTo(-5,-10);c.lineTo(1,16);c.closePath();
  c.lineTo(11,-5);c.lineTo(15,16);c.moveTo(11,-5);c.lineTo(9,-16);c.lineTo(16,-16);
  c.moveTo(-10,-15);c.lineTo(-3,-15);c.stroke();c.restore();
 };
 if(shared){
  // Shared asphalt gets paired walking and cycling symbols without a
  // divider or directional arrows that would imply separate lanes.
  stencil(89,0);
  c.strokeStyle='#edeade';c.lineCap='round';c.lineWidth=5;
  c.beginPath();c.ellipse(41,502,4,5,0,0,2*Math.PI);c.stroke();
  c.beginPath();c.moveTo(40,513);c.lineTo(34,527);c.lineTo(24,542);
  c.moveTo(34,527);c.lineTo(46,542);c.moveTo(28,523);c.lineTo(40,513);
  c.lineTo(49,524);c.stroke();
 }else if(twoWay){stencil(95,0);stencil(33,Math.PI);}else stencil(64,0);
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

// Only the existing authored Myslym projection and the two documented
// February 2026 source edges can opt into the neutral bed.
const myslymWay='way/173691260';
function reviewedMyslymSection(s:{nodes:readonly string[];evidence?:string}){
 const [a,b]=s.nodes;
 return s.evidence==='osm-side-track-estimated-offset'&&
  ((a==='1854612499'&&b==='11106084034')||(a==='11106084034'&&b==='6882923945'));
}
function reviewedFinish(stock:T.MeshStandardMaterial){
 const neutral=finish(false,true),material=stock.clone(),map=neutral.map;
 neutral.dispose();
 if(!map||!material.map){map?.dispose();return {material};}
 material.customProgramCacheKey=()=> 'tirana27-myslym-cycle-bed-v1';
 material.onBeforeCompile=(shader)=>{
  shader.uniforms.myslymNeutralMap={value:map};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute float cycleFinish;\nvarying float vCycleFinish;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nvCycleFinish = cycleFinish;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nuniform sampler2D myslymNeutralMap;\nvarying float vCycleFinish;')
   .replace('#include <map_fragment>',`if (vCycleFinish > 0.5) {
     diffuseColor *= texture2D(myslymNeutralMap, vMapUv);
    } else {
     #include <map_fragment>
    }`);
 };
 return {material,map};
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
 private readonly materials=new Map<boolean|'shared',T.MeshStandardMaterial>();
 private context?:CycleContext;
 private reviewed?:ReturnType<typeof reviewedFinish>;
 private retired=false;
 private kerb?:T.BufferGeometry;
 private concrete?:T.MeshStandardMaterial;
 constructor(private world:object,private details:RoadDetails,private blocked?:Blocked,private roadY=.09,private myslymNeutral=false){
  this.paths=cyclePaths([...details.cycles,...(details.sideTracks??[]),...(details.parkCycles??[])]);
  this.group.name='Tirana: surveyed cycle paths';
 }
 private *prepare(){
  this.context=yield* cycleContext(this.world,this.paths,this.details.decals,TRANSIT_SITES,this.details.cycles);
 }
 private *build(path:CyclePath){
  if(!this.context)return;
  const scoped=this.myslymNeutral&&path.way===myslymWay&&!path.twoWay;
  const plan=yield* buildCyclePath(path,this.context,this.blocked,this.roadY,scoped?reviewedMyslymSection:undefined);
  const root=new T.Group();root.name=path.way;
  root.userData={twoWay:path.twoWay,tiles:plan.tiles,gaps:plan.skipped,kerbs:plan.kerbs.length};
  if(plan.positions.length){
   const key=path.shared?'shared':path.twoWay;
   if(!this.materials.has(key))this.materials.set(key,finish(path.twoWay,path.shared,path.shared));
   yield;
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(plan.positions,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(plan.uv,2));g.computeVertexNormals();
   let material=this.materials.get(key)!;
   if(plan.finish?.some(Boolean)){
    this.reviewed??=reviewedFinish(material);
    if(this.reviewed.map){g.setAttribute('cycleFinish',new T.Uint8BufferAttribute(plan.finish,1));material=this.reviewed.material;}
   }
   const surface=new T.Mesh(g,material);
   surface.receiveShadow=true;surface.name=path.shared?'Shared pedestrian and bicycle path':'Asphalt and directional paint';root.add(surface);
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
  this.reviewed?.map?.dispose();this.reviewed?.material.dispose();
  for(const material of this.materials.values()){material.map?.dispose();material.dispose();}
  this.materials.clear();
 }
}
