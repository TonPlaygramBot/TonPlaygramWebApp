import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {MAPPED_PARKS} from './mappedAmenitiesCore.mjs';
import {CANOPY_TREES} from '../tirana-street-life/canopyRegistry.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {frasheriParkFeatures,FRASHERI_REFERENCES,type FrasheriFeature} from './frasheriPark.mjs';

type PartList=T.BufferGeometry[];
const box=(g:PartList,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0)=>
 g.push(new T.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z));
const rod=(g:PartList,a:T.Vector3,b:T.Vector3,r:number)=>{
 const delta=b.clone().sub(a),len=delta.length();
 const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
 g.push(new T.CylinderGeometry(r,r,len,6).applyQuaternion(rot).translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2));
};
const bearing=(root:T.Group,batch:PartList,color:number,metalness=0)=>{
 if(!batch.length)return;
 const geom=mergeGeometries(batch);
 batch.forEach(p=>p.dispose());
 if(!geom)return;
 const mesh=new T.Mesh(geom,new T.MeshStandardMaterial({color,metalness,roughness:metalness>.1?.56:.91}));
 mesh.receiveShadow=true;
 root.add(mesh);
};
function buildCourt(root:T.Group,s:FrasheriFeature){
 const [surface,paint,support,board,rim,net]:PartList[]=Array.from({length:6},()=>[]);
 const z0=-s.d*.5+.2,z1=s.d*.5-.20,inside=s.w*.5-.19;
 box(surface,0,.096,0,s.w,.045,s.d);
 for(const z of [z0,z1])box(paint,0,.122,z,s.w-.37,.008,.042);
 for(const x of [-inside,inside])box(paint,x,.122,0,.042,.008,z1-z0);
 for(const x of [-1.05,1.05])box(paint,x,.122,z0+.94,.044,.008,1.88);
 box(paint,0,.122,z0+1.88,2.1,.008,.048);
 for(let i=0;i<14;i++){
  const a=Math.PI*i/14,b=Math.PI*(i+1)/14;
  rod(paint,new T.Vector3(Math.cos(a)*2.9,.124,z0+Math.sin(a)*2.9),new T.Vector3(Math.cos(b)*2.9,.124,z0+Math.sin(b)*2.9),.017);
 }
 // October 2020 site photo shows blue surfacing and a white portable
 // braced support resting on a broad weighted base. No temporary fence.
 box(support,0,.225,z0+.53,.99,.26,1.01);
 for(const x of [-.35,.35]){
  box(support,x,1.42,z0+.05,.09,2.44,.09);
  rod(support,new T.Vector3(x,.36,z0+.96),new T.Vector3(x,2.60,z0+.10),.046);
 }
 box(support,0,2.60,z0+.13,.82,.10,.12);
 box(support,0,2.61,z0+.23,.115,.10,.56);
 box(board,0,2.74,z0+.39,1.13,.66,.052);
 box(support,0,2.74,z0+.42,.43,.03,.025);
 for(const x of [-.22,.22])box(support,x,2.63,z0+.42,.028,.24,.025);
 const ringY=2.49,ringZ=z0+.63,r=.181;
 rim.push(new T.TorusGeometry(r,.018,6,14).rotateX(Math.PI/2).translate(0,ringY,ringZ));
 for(let i=0;i<9;i++){
  const a=i*Math.PI*2/9,b=a+.30;
  rod(net,new T.Vector3(Math.cos(a)*r,ringY,ringZ+Math.sin(a)*r),new T.Vector3(Math.cos(b)*.10,ringY-.25,ringZ+Math.sin(b)*.10),.009);
 }
 bearing(root,surface,0x454b82);bearing(root,paint,0xebe7e1);bearing(root,support,0xf0eee5,.14);
 bearing(root,board,0xe7e3cf);bearing(root,rim,0xb4593f,.16);bearing(root,net,0xe7d9b6);
}
function buildPlayground(root:T.Group,s:FrasheriFeature){
 const [surface,frame,play,wood]:PartList[]=Array.from({length:4},()=>[]);
 box(surface,0,.09,0,s.w,.044,s.d);
 for(const x of [-1.45,-.52])for(const z of [-.75,.13])box(frame,x,.91,z,.085,1.64,.085);
 box(wood,-.99,.95,-.31,1.14,.09,1.02);
 box(play,-.99,1.78,-.31,1.20,.10,1.10);
 box(play,-.99,.55,.77,.63,.065,1.55,.59);
 for(const x of [-1.31,-.67])box(frame,x,.60,.77,.045,.10,1.55,.59);
 for(let i=0;i<5;i++)box(frame,-.99,.21+i*.16,-1.05,.67,.046,.09);
 for(const x of [.63,1.52]){
  rod(frame,new T.Vector3(x,.10,-1.06),new T.Vector3(x,1.64,-.36),.047);
  rod(frame,new T.Vector3(x,.10,.34),new T.Vector3(x,1.64,-.36),.047);
 }
 box(frame,1.075,1.64,-.36,1.05,.083,.083);
 for(const x of [.95,1.22])box(frame,x,1.01,-.36,.022,1.11,.022);
 box(wood,1.085,.44,-.36,.52,.069,.22);
 box(play,1.07,.26,1.18,.19,.11,.77,-.08);
 box(frame,1.07,.18,1.18,.12,.24,.12);
 bearing(root,surface,0x91655d);bearing(root,frame,0x456b67,.25);bearing(root,play,0xca9749);bearing(root,wood,0x99734e);
}
/** Bounded original geometry, built lazily and kept out of existing paths. */
export class FrasheriParkDetails{
 readonly group=new T.Group();
 readonly features:FrasheriFeature[];
 private readonly mounted=new Map<string,T.Group>();
 constructor(world:typeof WORLD,options:StreetDetailOptions={}){
  this.group.name='Tirana:Frashëri family park';
  this.group.userData={references:FRASHERI_REFERENCES,accuracy:'Mapped park; court finish and support type reference 2020 site photography; dimensions and positions are authored approximations.'};
  this.features=frasheriParkFeatures(MAPPED_PARKS,world,CANOPY_TREES,options.track?ribbonExclusion(options.track):undefined);
 }
 update(viewer:{x:number;z:number},battery=false){
  for(const f of this.features){
   const show=Math.hypot(viewer.x-f.x,viewer.z-f.z)<(battery?84:135);
   let group=this.mounted.get(f.kind);
   if(!group&&show){
    group=new T.Group();
    group.name=f.kind==='court'?'Vëllezërit Frashëri · Basketboll':'Vëllezërit Frashëri · Kënd lojërash';
    group.position.set(f.x,groundHeight(f.x,f.z),f.z);group.rotation.y=f.yaw;
    if(f.kind==='court')buildCourt(group,f);else buildPlayground(group,f);
    this.group.add(group);this.mounted.set(f.kind,group);
   }
   if(group)group.visible=show;
  }
 }
 dispose(){
  this.group.traverse(obj=>{if(obj instanceof T.Mesh){obj.geometry.dispose();(obj.material as T.Material).dispose();}});
  this.group.removeFromParent();this.group.clear();this.mounted.clear();
 }
}
