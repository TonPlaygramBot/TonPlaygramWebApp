import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {fixtureBase,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {mappedPublicWaterPoints} from './publicWaterPoints.mjs';

const CAP=10;
const cabinet=()=>[
 new T.BoxGeometry(.39,.055,.35).translate(0,.03,0),
 new T.BoxGeometry(.25,.76,.23).translate(0,.40,0),
 new T.BoxGeometry(.30,.065,.26).translate(0,.78,0),
 new T.BoxGeometry(.22,.025,.22).translate(0,.805,0)
];
const steel=()=>[
 new T.CylinderGeometry(.026,.026,.19,8).translate(0,.91,-.069),
 new T.CylinderGeometry(.022,.022,.12,8).rotateX(Math.PI/2).translate(0,1.,-.02),
 new T.CylinderGeometry(.026,.026,.028,8).translate(0,.988,.044),
 new T.CylinderGeometry(.075,.075,.008,12).translate(0,.823,.036),
 ...[-.045,-.023,0,.023,.045].map(x=>new T.BoxGeometry(.009,.007,.11).translate(x,.829,.036))
];

export class PublicWaterPointLayer {
 readonly group=new T.Group();
 private readonly points:ReturnType<typeof mappedPublicWaterPoints>;
 private meshes:T.InstancedMesh[]=[];
 private dummy=new T.Object3D();
 private last=-Infinity;private dead=false;
 constructor(blocked?:(x:number,z:number,pad:number)=>boolean,private readonly paving?:PavingSource){
  this.points=mappedPublicWaterPoints(blocked);
  this.group.name='Tirana: inferred appearances of mapped public water points';
  this.group.userData={eligible:this.points.length,accuracy:'Mapped source pins; noninteractive fixtures with estimated appearance'};
  if(!this.points.length)return;
  for(const [parts,material] of [
   [cabinet(),new T.MeshStandardMaterial({color:0xb0b1a9,roughness:.83})],
   [steel(),new T.MeshStandardMaterial({color:0x6d8185,roughness:.36,metalness:.47})]
  ] as const){
   const buffers=parts.map(p=>{const v=p.toNonIndexed();p.dispose();return v;});
   const geo=mergeGeometries(buffers);buffers.forEach(p=>p.dispose());
   if(!geo){material.dispose();continue;}
   const mesh=new T.InstancedMesh(geo,material,CAP);mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
   mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   this.meshes.push(mesh);this.group.add(mesh);
  }
 }
 update(seconds:number,viewer:{x:number;z:number},battery:boolean){
  if(this.dead||seconds>=this.last&&seconds-this.last<.3)return;this.last=seconds;
  const nearby=this.points.map(p=>({p,d:(p.x-viewer.x)**2+(p.z-viewer.z)**2}))
   .filter(o=>o.d<(battery?85:154)**2).sort((a,b)=>a.d-b.d).slice(0,battery?6:CAP);
  for(let n=0;n<nearby.length;n++){
   const {p}=nearby[n];this.dummy.position.set(p.x,fixtureBase(this.paving,p.x,p.z,groundHeight(p.x,p.z)+.065),p.z);
   this.dummy.scale.set(1,p.refill?1.08:1,1);this.dummy.updateMatrix();
   for(const mesh of this.meshes)mesh.setMatrixAt(n,this.dummy.matrix);
  }
  this.meshes.forEach(mesh=>{mesh.count=nearby.length;mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true;});
 }
 retire(){this.dead=true;}
 dispose(){this.retire();this.meshes.forEach(mesh=>{mesh.dispose();mesh.geometry.dispose();(mesh.material as T.Material).dispose();});
  this.meshes=[];this.group.clear();this.group.removeFromParent();}
}
