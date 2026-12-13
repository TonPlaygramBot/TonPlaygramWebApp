import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {URBAN_MONUMENTS} from '../tirana-landmarks/urbanMonuments.mjs';
import {pavementHeight} from '../tiranastreets/shared/streetLayout.mjs';
import {cycleDisplays,dibraElevations,tahsinForecourt,monumentSides} from './DibraTrade';
import {MARKET_ID,NINE_STOREY_IDS} from '../tirana-city-source/oldTownExterior.mjs';
import {pazariMarket} from './PazariMarket';
import {releaseOldTown} from './OldTownParts';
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
const market={x:477,z:-313},dibra={x:267,z:-145},hall={x:457,z:-302};
const tahsin={x:627,z:-296},blocks={x:231,z:-265},partisan={x:260,z:-78},shop={x:406,z:-141};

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
 private displays?:ReturnType<typeof pazariMarket>;
 private checkedMarket=false;
 private blockDetails?:T.Group;private bicycles?:T.Group;private forecourt?:T.Group;private stonework?:T.Group;
 private readonly blocked:(x:number,z:number,pad:number)=>boolean;
 private dead=false;private triedPaving=false;private triedRacks=false;
 private paving?:Mounted;private racks?:Mounted;private texture?:T.Texture;
 constructor(private options:StreetDetailOptions={}){
  this.blocked=options.track?ribbonExclusion(options.track):()=>false;
  this.group.name='Tirana:Old Town mapped public realm';
  this.group.userData={source:OLD_TOWN_FURNITURE_SOURCE,marketArea:MARKET_SETT_ID,accuracy:'Mapped footprint and rack point; original paving and hardware approximations.'};
 }
 update(viewer:Point,battery:boolean){
  if(this.dead)return;
  const visit=(p:Point,range:number)=>Math.hypot(p.x-viewer.x,p.z-viewer.z)<range;
  const showPaving=visit(market,battery?155:270),showRacks=visit(dibra,battery?120:205);
  const showHall=visit(hall,battery?100:180);
  const showBlocks=visit(blocks,battery?153:229),showBikes=visit(dibra,battery?54:92)||visit(shop,battery?54:92);
  const showStation=visit(tahsin,battery?57:101),showMonument=visit(partisan,battery?64:106);
  if(showBlocks&&!this.blockDetails){
   const selected=WORLD.buildings.filter(b=>NINE_STOREY_IDS.includes(b.id));
   this.blockDetails=dibraElevations(selected);this.group.add(this.blockDetails);
  }
  if(showStation&&!this.forecourt){
   this.forecourt=tahsinForecourt(STREET_LIFE,this.blocked);this.group.add(this.forecourt);
  }
  if(showMonument&&!this.stonework){
   this.stonework=monumentSides(URBAN_MONUMENTS,this.blocked);this.group.add(this.stonework);
  }
  if(this.blockDetails)this.blockDetails.visible=showBlocks;
  if(this.forecourt)this.forecourt.visible=showStation;
  if(this.stonework)this.stonework.visible=showMonument;
  if(showHall&&!this.checkedMarket){
   this.checkedMarket=true;
   const footprint=WORLD.buildings.find(b=>b.id===MARKET_ID)?.p;
   if(footprint&&!this.blocked(hall.x,hall.z,24)){
    this.displays=pazariMarket(footprint);
    if(this.displays)this.group.add(this.displays.hall,this.displays.display);
   }
  }
  if(this.displays){
   this.displays.hall.visible=showHall;
   this.displays.display.visible=visit(hall,battery?44:78);
  }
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
  if((showRacks||showBikes)&&!this.triedRacks){
   this.triedRacks=true;
   const sites=oldTownRacks(WORLD,NEIGHBOURHOOD.places,this.blocked);
   this.bicycles=cycleDisplays(sites,STREET_LIFE,this.blocked,pavementHeight);
   this.group.add(this.bicycles);
   const g=rackGeometry(sites);
   if(g){
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:0x586269,roughness:.47,metalness:.58}));
    mesh.name='9 Katëshet · public bicycle stands';mesh.receiveShadow=true;
    this.racks={mesh,...dibra};this.group.add(mesh);this.group.userData.rackSourceIds=sites.map(s=>s.id);
   }
  }
  if(this.bicycles)this.bicycles.visible=showBikes;
  if(this.paving)this.paving.mesh.visible=showPaving;
  if(this.racks){this.racks.mesh.visible=showRacks;this.racks.mesh.castShadow=!battery;}
 }
 retire(){this.dead=true;this.group.visible=false;}
 dispose(){
  for(const g of [this.blockDetails,this.bicycles,this.forecourt,this.stonework])if(g)releaseOldTown(g);
  this.blockDetails=this.bicycles=this.forecourt=this.stonework=undefined;
  if(this.displays){
   releaseOldTown(this.displays.hall);releaseOldTown(this.displays.display);
   this.displays=undefined;
  }
  this.retire();this.texture?.dispose();this.texture=undefined;
  for(const t of [this.paving,this.racks]){t?.mesh.geometry.dispose();if(t)(t.mesh.material as T.Material).dispose();}
  this.paving=this.racks=undefined;this.group.clear();this.group.removeFromParent();
 }
}
