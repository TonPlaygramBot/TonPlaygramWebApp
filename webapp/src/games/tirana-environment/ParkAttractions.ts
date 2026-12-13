import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {OperaFountain,operaPond} from './OperaFountain';
import {RiniaFountain} from '../tirana-city-source/RiniaFountain';
import {LANDMARK_DATA} from '../tirana-city-source/landmarkData.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {MappedParkLife} from './MappedParkLife';
import {FrasheriParkDetails} from './FrasheriParkDetails';
import {CathedralRailings} from './CathedralRailings';
import {EtcCorridorDetails} from './EtcCorridorDetails';
import type {WORLD} from '../tiranastreets/shared/world.mjs';

const KARL_TOPIA_WAYS=new Set(['37229363','548351119','549125847','549166140','549166141','549166142','736331978']);
const KARL_TOPIA_SOURCE='https://www.iknshpk.al/en/surveillance-reconception-fountain-zogu-i-zi-tirana';

// The central snapshot omits the neighbourhood extension's OSM metadata.
type NodeId=string|number;
type ParkRoad=(typeof WORLD)['roads'][number]&{
 way?:string; tags?:{junction?:string}; nodeA?:NodeId; nodeB?:NodeId;
};

// Use all seven mapped arcs; a centre calculated from just one arc is on the road.
export function karlTopiaIsland(world:{roads:readonly ParkRoad[]}){
 const arcs=world.roads.filter((r):r is ParkRoad&{way:string;nodeA:NodeId;nodeB:NodeId}=>
  r.way!==undefined&&KARL_TOPIA_WAYS.has(r.way)&&r.tags?.junction==='roundabout'&&r.nodeA!=null&&r.nodeB!=null);
 if(new Set(arcs.map(r=>r.way)).size!==KARL_TOPIA_WAYS.size)return null;
 const byStart=new Map(arcs.map(r=>[r.nodeA,r]));
 if(byStart.size!==arcs.length)return null;
 const used=new Set<NodeId>();const first=arcs[0];
 let edge:typeof first|undefined=first;
 let x=0,z=0,area2=0;
 while(edge&&!used.has(edge.nodeA)){
  const [a,b]=[edge.a,edge.b],cross=a[0]*b[1]-b[0]*a[1];
  used.add(edge.nodeA);area2+=cross;x+=(a[0]+b[0])*cross;z+=(a[1]+b[1])*cross;
  edge=byStart.get(edge.nodeB);
 }
 if(edge!==first||used.size!==arcs.length||!Number.isFinite(area2)||Math.abs(area2)<1)return null;
 x/=3*area2;z/=3*area2;
 const distance=(p:readonly number[],q:readonly number[])=>{
  const dx=q[0]-p[0],dz=q[1]-p[1],length=dx*dx+dz*dz;
  const t=length>0?Math.max(0,Math.min(1,((x-p[0])*dx+(z-p[1])*dz)/length)):0;
  return Math.hypot(x-p[0]-dx*t,z-p[1]-dz*t);
 };
 // Reject an exterior centroid and maintain clear space from every ground lane/path,
 // including those outside the identified ring. Widths are the in-game widths.
 let inside=false;
 for(const {a,b} of arcs)if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 if(!inside)return null;
 let clearance=Infinity;
 for(const r of world.roads){
  if(r.bridge||r.tunnel)continue;
  const w=Number.isFinite(r.w)&&r.w>0?r.w:8;
  if(Math.min(r.a[0],r.b[0])-x>19+w/2||x-Math.max(r.a[0],r.b[0])>19+w/2||
     Math.min(r.a[1],r.b[1])-z>19+w/2||z-Math.max(r.a[1],r.b[1])>19+w/2)continue;
  clearance=Math.min(clearance,distance(r.a,r.b)-w/2);
 }
 const radius=Math.min(17.5,clearance-2);
 return Number.isFinite(radius)&&radius>=7?{x,z,radius}:null;
}

class KarlTopiaWaterGarden {
 readonly group=new T.Group();
 private readonly water:T.Points;
 private last=-Infinity;
 private readonly jetRadius:number;
 constructor(readonly site:NonNullable<ReturnType<typeof karlTopiaIsland>>){
  const r=site.radius;
  this.group.name='Sheshi Karl Topia · landscaped island';
  this.group.userData={source:KARL_TOPIA_SOURCE,placement:'OSM road arcs',dimensions:'authored safe visual estimate'};
  this.group.position.set(site.x,groundHeight(site.x,site.z),site.z);
  const surface=(geometry:T.BufferGeometry,material:T.MeshStandardMaterial,y:number)=>{
   const mesh=new T.Mesh(geometry,material);mesh.position.y=y;mesh.receiveShadow=true;this.group.add(mesh);
  };
  surface(new T.CylinderGeometry(r,r,.16,48),new T.MeshStandardMaterial({color:0x53683b,roughness:.97}),.17);
  surface(new T.RingGeometry(r*.90,r,48).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0xa29d8b,roughness:.9}),.257);
  surface(new T.CylinderGeometry(r*.68,r*.68,.15,40),new T.MeshStandardMaterial({color:0x7b8b7b,roughness:.81}),.316);
  surface(new T.CircleGeometry(r*.645,40).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x3e6668,roughness:.31,metalness:.13}),.399);
  this.jetRadius=r*.49;
  const geometry=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(8*18*3),3).setUsage(T.DynamicDrawUsage));
  this.water=new T.Points(geometry,new T.PointsMaterial({color:0xd9f0f2,size:.105,transparent:true,opacity:.74,depthWrite:false}));
  this.water.frustumCulled=false;this.group.add(this.water);
  this.update(0);
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false){
  const distance=viewer?Math.hypot(viewer.x-this.site.x,viewer.z-this.site.z):0;
  this.group.visible=distance<(battery?175:320);
  this.water.visible=this.group.visible&&distance<(battery?65:135);
  if(!this.water.visible||!Number.isFinite(seconds)||(seconds>=this.last&&seconds-this.last<(battery ? .13 : .05)))return;
  this.last=seconds;
  const positions=this.water.geometry.getAttribute('position');
  for(let j=0;j<8;j++)for(let i=0;i<18;i++){
   const a=j*Math.PI/4,b=i*2.399963,t=((seconds*.89+i/18+j*.113)%1+1)%1;
   const spread=.045+.41*t,h=.48+Math.sin(t*Math.PI)*(j%2===0?1.8:1.35);
   positions.setXYZ(j*18+i,Math.cos(a)*this.jetRadius+Math.cos(b)*spread,h,Math.sin(a)*this.jetRadius+Math.sin(b)*spread);
  }
  positions.needsUpdate=true;
 }
 dispose(){
  this.group.removeFromParent();
  this.group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points){o.geometry.dispose();(o.material as T.Material).dispose();}});
  this.group.clear();
 }
}

/** Race-only exclusion affects whole furnishings, never shared map footprints. */
export class ParkAttractions {
 readonly group=new T.Group();
 readonly parks:MappedParkLife;
 readonly etcCorridor:EtcCorridorDetails;
 readonly frasheri:FrasheriParkDetails;
 readonly cathedralRailings:CathedralRailings;
 private fountain?:RiniaFountain;
 private opera?:OperaFountain;
 private karlTopia?:KarlTopiaWaterGarden;
 private dead=false;
 constructor(world:typeof WORLD,options:StreetDetailOptions={}){
  this.parks=new MappedParkLife(options);
  this.etcCorridor=new EtcCorridorDetails(world,options);
  this.frasheri=new FrasheriParkDetails(world,options);
  this.cathedralRailings=new CathedralRailings(options);
  const source=LANDMARK_DATA.fountain;
  const points=[...source.p,...source.jets.map(j=>j.p)];
  const x=points.reduce((sum,p)=>sum+p[0],0)/points.length;
  const z=points.reduce((sum,p)=>sum+p[1],0)/points.length;
  const radius=Math.max(...points.map(p=>Math.hypot(p[0]-x,p[1]-z)))+2;
  // Do not just set visibility once: the fountain updates its own visibility.
  if(!options.track||!ribbonExclusion(options.track)(x,z,radius))this.fountain=new RiniaFountain();
  const pond=operaPond(world,options.track?ribbonExclusion(options.track):undefined);
  if(pond){
   this.opera=new OperaFountain(pond);
   this.group.add(this.opera.group);
  }
  const island=karlTopiaIsland(world);
  if(island&&(!options.track||!ribbonExclusion(options.track)(island.x,island.z,island.radius))){
   this.karlTopia=new KarlTopiaWaterGarden(island);this.group.add(this.karlTopia.group);
  }
  this.group.name='Tirana:mapped-park-attractions';
  this.group.add(this.parks.group,this.etcCorridor.group,this.frasheri.group,this.cathedralRailings.group);
  if(this.fountain)this.group.add(this.fountain.group);
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false){if(this.dead)return;this.fountain?.update(seconds,viewer,battery);this.karlTopia?.update(seconds,viewer,battery);this.opera?.update(seconds,viewer,battery);if(viewer){this.parks.update(seconds,viewer,battery);this.etcCorridor.update(viewer,battery);this.frasheri.update(viewer,battery);this.cathedralRailings.update(viewer,battery);}}
 retire(){}
 dispose(){if(this.dead)return;this.dead=true;this.parks.dispose();this.etcCorridor.dispose();this.frasheri.dispose();this.cathedralRailings.dispose();this.fountain?.dispose();this.karlTopia?.dispose();this.opera?.dispose();this.group.removeFromParent();this.group.clear();}
}
