import {BoxGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3} from 'three';
import {fixtureContact,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {pavementHeight} from './shared/streetLayout.mjs';
import {DURRES_RETAIL_START as l,DURRES_RAIL_PANELS} from './shared/streetTreeSites.mjs';
export {DURRES_RAIL_PANELS,DURRES_RETAIL_TREES} from './shared/streetTreeSites.mjs';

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
