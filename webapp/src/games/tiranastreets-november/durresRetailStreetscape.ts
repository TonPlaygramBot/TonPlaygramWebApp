import {BoxGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3} from 'three';
import {MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {CANOPY_TREES} from '../tirana-street-life/canopyRegistry.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';
import {fixtureContact,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {pavementHeight} from './shared/streetLayout.mjs';
import {WORLD} from './shared/world.mjs';

// Photo-reviewed Domi–Deni block only. Measured against the authored roadway,
// not surveyed trunk coordinates or a claim of the botanical species.
const l=[-465.48,-272.93], r=[-410.52,-247.46];
const length=Math.hypot(r[0]-l[0],r[1]-l[1]);
const dx=(r[0]-l[0])/length, dz=(r[1]-l[1])/length;
const checked=WORLD.roads.some(a=>a.name==='Rruga e Durrësit'&&a.w===6.2&&!a.walk&&a.a.every((v,i)=>v===l[i])&&a.b.every((v,i)=>v===r[i]));
const at=(metres:number,offset:number)=>[l[0]+dx*metres-dz*offset,l[1]+dz*metres+dx*offset] as const;
const open=(a:readonly number[],b:readonly number[])=>!coversCrossing([...a],[...b],.35,1.3);
const treeRegistry=[...MAPPED_TREES,...CANOPY_TREES].filter(t=>Math.abs(t.x-l[0])<70&&Math.abs(t.z-l[1])<45);
export const DURRES_RETAIL_TREES=checked?[-4.15,4.15].flatMap((offset,side)=>
 (side?[11,23,36,48]:[10,22,34,46]).flatMap((m,i)=>{
  const [x,z]=at(m,offset);
  if(!open(at(m-.25,offset),at(m+.25,offset))||pavementHeight(x,z)<.20||treeRegistry.some(t=>Math.hypot(t.x-x,t.z-z)<3.7))return [];
  return [{id:`durres-retail-broadleaf/${side}/${i}`,x,z,shape:'upright',seed:1641+side*9+i,
    height:7.9+(i%3)*.46,crown:4.2+(i%2)*.38,zone:'durres-retail',accuracy:'Photo-matched boulevard cadence; approximate trunk coordinates',
    speciesAccuracy:'Upright deciduous habit only; exact species unverified'}];
 })):[];
const bays=(from:number,count:number)=>Array.from({length:count},(_,i)=>[from+i*2.35,from+(i+1)*2.35] as const);
export const DURRES_RAIL_PANELS=checked?[...bays(9,5),...bays(27,6)].map(([from,to])=>[at(from,-3.42),at(to,-3.42)] as const)
 .filter(([a,b])=>open(a,b)&&pavementHeight(...a)>.20&&pavementHeight(...b)>.20):[];
const baseVec=(x:number,y:number,z:number)=>new Vector3(x,y,z);

export class DurresRetailRailings {
 readonly group=new Group();
 private geo=new BoxGeometry(1,1,1);
 private paint=new MeshStandardMaterial({color:0x303532,roughness:.68,metalness:.38});
 private bars=new InstancedMesh(this.geo,this.paint,DURRES_RAIL_PANELS.length*6);
 private last:Array<unknown>=[];
 constructor(){
  this.group.name='Durrësit Domi–Deni · photo-reviewed sidewalk rail';
  this.bars.instanceMatrix.setUsage(DynamicDrawUsage);this.bars.count=0;this.bars.receiveShadow=true;
  this.group.add(this.bars);
 }
 update(paving:PavingSource,viewer:{x:number;z:number}){
  this.group.visible=Math.hypot(viewer.x-l[0],viewer.z-l[1])<135;
  if(!this.group.visible)return;
  const cells=DURRES_RAIL_PANELS.flatMap(pair=>pair.map(p=>paving.raisedPavingAt(...p)));
  if(cells.length===this.last.length&&cells.every((v,i)=>v===this.last[i]))return;
  this.last=cells;
  const mat=new Matrix4(),q=new Quaternion(),axis=new Vector3(0,1,0);
  let n=0;
  const bar=(a:Vector3,b:Vector3,thickness:number)=>{
   const vector=b.clone().sub(a),len=vector.length();
   q.setFromUnitVectors(axis,vector.normalize());
   mat.compose(a.clone().lerp(b,.5),q,baseVec(thickness,len,thickness));this.bars.setMatrixAt(n++,mat);
  };
  for(const [[ax,az],[bx,bz]] of DURRES_RAIL_PANELS){
   const ay=fixtureContact(paving,ax,az,pavementHeight(ax,az));
   const by=fixtureContact(paving,bx,bz,pavementHeight(bx,bz));
   if(ay===undefined||by===undefined)continue; // unloaded or pedestrian opening
   const a=(y:number)=>baseVec(ax,ay+y,az),b=(y:number)=>baseVec(bx,by+y,bz);
   bar(a(.06),a(.92),.064);bar(b(.06),b(.92),.064);
   bar(a(.23),b(.23),.034);bar(a(.90),b(.90),.046);
   bar(a(.26),b(.87),.025);bar(a(.87),b(.26),.025);
  }
  this.bars.count=n;this.bars.instanceMatrix.needsUpdate=true;this.bars.computeBoundingSphere();
 }
 dispose(){this.group.removeFromParent();this.geo.dispose();this.paint.dispose();}
}
