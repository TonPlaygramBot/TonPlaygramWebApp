import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {surfaceGeometry} from '../tirana-environment/riverGeometry';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD} from './data.mjs';
import {marketSettPolygons,oldTownRacks,MARKET_SETT_ID,OLD_TOWN_FURNITURE_SOURCE} from './oldTownPublicRealm.mjs';

type Point={x:number;z:number};
type Mounted={mesh:T.Mesh;x:number;z:number};
const metres=3.36;
const market={x:477,z:-313},dibra={x:267,z:-145};

function makeSettTexture(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 ctx.fillStyle='#655d51';ctx.fillRect(0,0,256,256);
 let seed=0x16afb6;
 const tones=['#a4927f','#a99883','#ac9a88','#a59483','#9f8d7d','#ab9880','#b3a390','#9b8b7c'];
 for(let j=0;j<12;j++)for(let i=-1;i<12;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const x=Math.floor((i+(j%2)*.5)*256/12),z=Math.floor(j*256/12);
  ctx.fillStyle=tones[(seed>>>16)%tones.length];ctx.fillRect(x+1,z+1,20,20);
  ctx.fillStyle='rgba(255,248,226,.12)';ctx.fillRect(x+1,z+1,20,1);
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=2;
 return tex;
}

function rackGeometry(sites:ReturnType<typeof oldTownRacks>){
 const pieces:T.BufferGeometry[]=[];
 for(const s of sites)for(let i=0;i<s.count;i++){
  const g=new T.TubeGeometry(new T.CatmullRomCurve3([
   new T.Vector3(0,.02,-.35),new T.Vector3(0,.61,-.35),new T.Vector3(0,.69,-.25),new T.Vector3(0,.70,0),new T.Vector3(0,.69,.25),
   new T.Vector3(0,.61,.35),new T.Vector3(0,.02,.35)
  ]),16,.031,6,false);
  const along=(i-(s.count-1)/2)*.49,x=s.x+along*Math.cos(s.yaw),z=s.z-along*Math.sin(s.yaw);
  pieces.push(g.rotateY(s.yaw).translate(x,groundHeight(x,z)+.075,z));
 }
 const geometry=pieces.length?mergeGeometries(pieces,false):null;pieces.forEach(g=>g.dispose());
 return geometry;
}

/** Static original source-bound surface/racks. No contacts, remodelled roads,
 * third-party textures, or per-frame geometry construction away from this area. */
export class OldTownPublicRealmLayer{
 readonly group=new T.Group();
 private dead=false;private triedPaving=false;private triedRacks=false;
 private paving?:Mounted;private racks?:Mounted;private texture?:T.Texture;
 constructor(private options:StreetDetailOptions={}){
  this.group.name='Tirana:Old Town mapped public realm';
  this.group.userData={source:OLD_TOWN_FURNITURE_SOURCE,marketArea:MARKET_SETT_ID,accuracy:'Mapped footprint and rack point; original paving and hardware approximations.'};
 }
 update(viewer:Point,battery:boolean){
  if(this.dead)return;
  const visit=(p:Point,range:number)=>Math.hypot(p.x-viewer.x,p.z-viewer.z)<range;
  const showPaving=visit(market,battery?155:270),showRacks=visit(dibra,battery?120:205);
  if(showPaving&&!this.triedPaving){
   this.triedPaving=true;
   const polygons=marketSettPolygons(WORLD,NEIGHBOURHOOD.polygonFeatures,this.options.track);
   const geos=polygons.map(poly=>surfaceGeometry(poly,.099,metres));
   const g=geos.length?mergeGeometries(geos,false):null;geos.forEach(geo=>geo.dispose());
   if(g){
    this.texture=makeSettTexture()??undefined;
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map:this.texture??null,color:this.texture?0xffffff:0xa49380,roughness:.94,polygonOffset:true,polygonOffsetFactor:-2}));
    mesh.name='Pazari i Ri · mapped sett apron';mesh.receiveShadow=true;
    this.paving={mesh,...market};this.group.add(mesh);
   }
  }
  if(showRacks&&!this.triedRacks){
   this.triedRacks=true;
   const sites=oldTownRacks(WORLD,NEIGHBOURHOOD.places,this.options.track?ribbonExclusion(this.options.track):undefined);
   const g=rackGeometry(sites);
   if(g){
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:0x586269,roughness:.47,metalness:.58}));
    mesh.name='9 Katëshet · public bicycle stands';mesh.receiveShadow=true;
    this.racks={mesh,...dibra};this.group.add(mesh);this.group.userData.rackSourceIds=sites.map(s=>s.id);
   }
  }
  if(this.paving)this.paving.mesh.visible=showPaving;
  if(this.racks){this.racks.mesh.visible=showRacks;this.racks.mesh.castShadow=!battery;}
 }
 retire(){this.dead=true;this.group.visible=false;}
 dispose(){
  this.retire();this.texture?.dispose();this.texture=undefined;
  for(const t of [this.paving,this.racks]){t?.mesh.geometry.dispose();if(t)(t.mesh.material as T.Material).dispose();}
  this.paving=this.racks=undefined;this.group.clear();this.group.removeFromParent();
 }
}
