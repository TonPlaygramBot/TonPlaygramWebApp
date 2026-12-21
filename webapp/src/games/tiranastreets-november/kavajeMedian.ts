import {BoxGeometry,DoubleSide,Group,InstancedMesh,Matrix4,Mesh,MeshStandardMaterial,Quaternion,Raycaster,Vector3} from 'three';
import {WORLD} from './shared/world.mjs';
import {clearRoadSegment,clearStreetPoint} from './shared/streetSafety.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';
import {CANOPY_TREES} from '../tirana-street-life/canopyRegistry.mjs';
import {fixtureContact,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import type {CanopyTree} from '../tirana-street-life/canopyRegistry.mjs';

const a=[-1038.09,87.55] as const,b=[-1119.08,121.14] as const;
const tangent=(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]),normal=(b[1]-a[1])/Math.hypot(b[0]-a[0],b[1]-a[1]);
const point=(s:number,m:number)=>[a[0]+tangent*s+normal*m,a[1]+normal*s-tangent*m] as const;
const twoLanes=WORLD.roads.some(r=>r.id==='173191502:2'&&r.w===6.2&&r.a.every((v,i)=>v===a[i])&&r.b.every((v,i)=>v===b[i]))&&
 WORLD.roads.some(r=>r.id==='552713973:0'&&r.w===6.2&&r.a.join(',')==='-1114.9,131.13'&&r.b.join(',')==='-1043.95,102.19');
const clear=(p:readonly [number,number],q:readonly [number,number],margin:number)=>clearRoadSegment([...p],[...q],margin)&&!coversCrossing([...p],[...q],margin,1.5);

// Geotagged IrdiIs photos show the X-pattern on the flank of the planted
// separator. No opposite railing, sidewalk fence or exact species inferred.
export const KAVAJE_MEDIAN_TREES:readonly CanopyTree[]=twoLanes?[14,24,35,46,58].flatMap((s,i)=>{
 const p=point(s,5.28),[x,z]=p;
 if(!clearStreetPoint({x,z},.58)||!clear(point(s-.2,5.28),point(s+.2,5.28),.55)||
  CANOPY_TREES.some(t=>Math.abs(t.x-x)<4&&Math.hypot(t.x-x,t.z-z)<4))return [];
 return [{id:`kavaje-reviewed-median/${i}`,x,z,height:8.4+i%3*.42,crown:4.0+i%2*.42,shape:'garden',seed:651+i,zone:'kavaje-verified-median',accuracy:'Existing median and photo-supported tree rhythm; trunk locations approximate',speciesAccuracy:'Spreading deciduous habit only'}];
}):[];
export const KAVAJE_MEDIAN_RAILS=twoLanes?Array.from({length:20},(_,i)=>[point(11+i*2.6,3.62),point(11+(i+1)*2.6,3.62)] as const).filter(([p,q])=>clear(p,q,.35)):[];
export class KavajeMedianRail {
 readonly group=new Group();
 private geo=new BoxGeometry(1,1,1);
 private mat=new MeshStandardMaterial({color:0x303734,metalness:.38,roughness:.65});
 private batch=new InstancedMesh(this.geo,this.mat,KAVAJE_MEDIAN_RAILS.length*6);
 private last:Array<unknown>=[];
 private probeMaterial=new MeshStandardMaterial({side:DoubleSide});
 private probe=new Raycaster();
 // The median is an existing unraised surface, not a sidewalk slab. Reuse
 // the road layer's streamed geometry and restrict the ray to the ground band.
 private base(paving:PavingSource,x:number,z:number){
  const g=paving.raisedPavingAt(x,z);
  if(!g)return;
  const ground=groundHeight(x,z),step=fixtureContact(paving,x,z,ground+.23);
  if(step!==undefined)return step;
  this.probe.set(new Vector3(x,ground+.45,z),new Vector3(0,-1,0));this.probe.far=.58;
  return this.probe.intersectObject(new Mesh(g,this.probeMaterial),false)[0]?.point.y;
 }
 constructor(){this.group.name='Kavajës: photographed median railing';this.batch.count=0;this.batch.receiveShadow=true;this.group.add(this.batch);}
 update(paving:PavingSource,viewer:{x:number;z:number}){
  this.group.visible=Math.hypot(viewer.x-a[0],viewer.z-a[1])<140;
  if(!this.group.visible)return;
  const sources=KAVAJE_MEDIAN_RAILS.flatMap(pair=>pair.map(p=>paving.raisedPavingAt(...p)));
  if(sources.length===this.last.length&&sources.every((g,i)=>g===this.last[i]))return;
  this.last=sources;
  let n=0;
  const bar=(p:Vector3,q:Vector3,t:number)=>{
   const v=q.clone().sub(p),length=v.length();
   this.batch.setMatrixAt(n++,new Matrix4().compose(p.clone().lerp(q,.5),new Quaternion().setFromUnitVectors(new Vector3(0,1,0),v.normalize()),new Vector3(t,length,t)));
  };
  const mountedPosts=new Set<string>();
  for(const [[x,z],[u,w]] of KAVAJE_MEDIAN_RAILS){
   const y=this.base(paving,x,z),h=this.base(paving,u,w);
   if(y===undefined||h===undefined)continue;
   const p=(v:number)=>new Vector3(x,y+v,z),q=(v:number)=>new Vector3(u,h+v,w);
   // A joint belongs to both neighbouring panels, but its post is one mesh.
   // Claim it only once both ends of this panel have loaded ground contact.
   for(const [key,at] of [[`${x},${z}`,p],[`${u},${w}`,q]] as const){
    if(mountedPosts.has(key))continue;
    mountedPosts.add(key);bar(at(.025),at(.91),.058);
   }
   bar(p(.23),q(.23),.036);bar(p(.90),q(.90),.044);bar(p(.25),q(.86),.026);bar(p(.86),q(.25),.026);
  }
  this.batch.count=n;this.batch.instanceMatrix.needsUpdate=true;this.batch.computeBoundingSphere();
 }
 dispose(){this.group.removeFromParent();this.geo.dispose();this.mat.dispose();this.probeMaterial.dispose();}
}
