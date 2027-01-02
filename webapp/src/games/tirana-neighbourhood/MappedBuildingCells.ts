import {indexPartyWalls,coveredTo,firstExposedRow,type PartyWalls} from './partyWalls.mjs';
import {buildingSurfaceUV} from '../tirana-environment/buildingSurfaceUV.mjs';
import {siteFormwork} from './siteFormwork';
import {upperWallEligible,streetLevelFit,parapetTrim} from './upperWallFinish';
import {lowRiseFinish,lowRiseFront} from './lowRiseFacade';
import {facadeFinish,installUpperGlass,paneCode,streetPaneCode} from './upperFacade';
import {DEDICATED_ACCESS_BUILDING_IDS,ROOFTOP_HEIGHT_ESTIMATES} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {CITY_RADIUS, CITY_CACHE, runCityWork} from '../tiranastreets/renderSettings';
import {housingProfile,mappedHouseRoof} from '../tirana-east/housingCore.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {CellWorkQueue} from './cellWorkQueue.mjs';
import {sourceSurfaceClass,installFacadePhotomaterials} from './facadePhotomaterials';
import {appendBuildingShell,shellGeometry,type ShellBatch,type OrdinaryShellBudget} from './buildingShell';
import {hasSelimGable} from './selimGable';
import {allRoof,resolveExterior,sourceBuildingColour,splitRestaurant,windowRows,taggedRoofColour,ordinaryRoofTint} from './buildingAppearance';
import {reviewedFrontage} from './reviewedFrontage.mjs';
import {delijorgjiObservedEdges,delijorgjiElevation} from './delijorgjiElevation.mjs';
import {installStreetTrimFinish,streetTrimUv} from './streetTrimFinish';
import {gorenjeBalconyParts} from './gorenjeBalconyParts.mjs';
import {regionalWindowBayDimensions,regionalWindowHeight} from './wallWindows.mjs';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {bareLowRiseEdge,narrowFacadeBay,ordinarySillEligible,ordinarySurroundPaneCount,reserveOrdinarySurround,ORDINARY_SURROUND_CELL_PANES,type OrdinarySurroundBudget} from './narrowFacadeBay';
import {EnvironmentMaterials} from '../tirana-environment/EnvironmentMaterials';
import {surfaceGeometry} from '../tirana-environment/riverGeometry';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {facadeEdges,type FacadeEdge} from '../tirana-city-source/sourceCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {OBSERVED_HEIGHTS} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
type Bucket={x:number;z:number;buildings:any[];root?:T.Group;detail?:T.Group;used:number};
type Point={x:number;z:number};
type Front={bucket:Bucket;a:number[];b:number[]};
type Footprint={building:any;bounds:number[];order:number};
type District={key:string;buildings:Footprint[];bounds:number[];root?:T.Group;ready?:boolean;used:number};
const FIRST_SHELL_RADIUS=180;
const SHELL_RADIUS=2200, RETAIN_RADIUS=2700, DISTRICT_CACHE=64;
// Bounded original modular shell pilot: at most eight owned district
// reservations, one whole near ordinary building in each. Far and scenery
// representations retain their previous topology.
const MODULAR_DISTRICT_LIMIT=8;
const MODULAR_FALLBACK_CELL_BYTES=256*1024, MODULAR_FALLBACK_TOTAL_BYTES=1024*1024;
const SHELL_SHADOW_RANGE=125, SHELL_SHADOW_RESAMPLE=12, SHELL_SHADOW_BATCHES=4, SHELL_SHADOW_TRIANGLES=6000;
const FRONT_RANGE=28, FRONT_RECHECK=4, FRONT_CELL_LIMIT=190;
const viewerDistance=(viewer:Point,p:Point)=>(p.x-viewer.x)**2+(p.z-viewer.z)**2;
function frontDistance(viewer:Point,{a,b}:Front){
 const dx=b[0]-a[0],dz=b[1]-a[1];
 const span=dx*dx+dz*dz;
 if(span<=0)return Infinity;
 const t=Math.max(0,Math.min(1,((viewer.x-a[0])*dx+(viewer.z-a[1])*dz)/span));
 return (a[0]+t*dx-viewer.x)**2+(a[1]+t*dz-viewer.z)**2;
}
const distanceToBounds=(viewer:{x:number;z:number},b:number[])=>Math.hypot(Math.max(b[0]-viewer.x,0,viewer.x-b[2]),Math.max(b[1]-viewer.z,0,viewer.z-b[3]));

// Interleave six local cell bits per axis for compact, camera-independent
// groups. Using distance alone formed rings with huge culling spheres.
function spread(value:number){
 let v=Math.floor(value/15)&63;
 v=(v|(v<<4))&0x0f0f;
 v=(v|(v<<2))&0x3333;
 return (v|(v<<1))&0x5555;
}
function shellOrder(district:District,viewer:{x:number;z:number}){
 const list=district.buildings.map(({building,bounds,order})=>({building,order,distance:distanceToBounds(viewer,bounds)}))
  .sort((a,b)=>a.distance-b.distance);
 // Publish the same closest 128 right away. Preserve draw and work budgets.
 if(list.length<=256)return list;
 const rest=list.splice(128).sort((a,b)=>a.order-b.order);
 const groups:{start:number;distance:number}[]=[];
 for(let i=0;i<rest.length;i+=128){
  let distance=Infinity;
  for(let k=i;k<Math.min(i+128,rest.length);k++)distance=Math.min(distance,rest[k].distance);
  groups.push({start:i,distance});
 }
 // Keep the short tail last so no two spatial clusters share a draw.
 const tail=rest.length%128?groups.pop():undefined;
 groups.sort((a,b)=>a.distance-b.distance);
 if(tail)groups.push(tail);
 for(const {start} of groups)for(let i=start;i<Math.min(start+128,rest.length);i++)list.push(rest[i]);
 return list;
}

// Direct-mode bay geometry also serves non-streamed consumers. The district
// pass shares the two repeated corners without changing UVs or triangle order.
const indexedPane=[[-1,1,0,1],[-1,-1,0,0],[1,1,1,1],[1,-1,1,0]];
const expandedPane=[0,1,2,1,3,2].map(i=>indexedPane[i]);

// Same six faces as BoxGeometry, evaluated in the wall's local frame. Use
// metric concrete coordinates instead of stretching one tile across a block.
function copingTemplate(){
 const box=new T.BoxGeometry(1,1,1),flat=box.toNonIndexed();
 const points=flat.getAttribute('position'),normals=flat.getAttribute('normal'),uv=flat.getAttribute('uv');
 const vertices=Array.from({length:points.count},(_,i)=>({
  x:points.getX(i),y:points.getY(i),z:points.getZ(i),u:uv.getX(i),v:uv.getY(i),
  nx:normals.getX(i),ny:normals.getY(i),nz:normals.getZ(i)
 }));
 box.dispose();flat.dispose();
 return vertices;
}
let copingCorners:ReturnType<typeof copingTemplate>|undefined;
function appendCoping(e:FacadeEdge,top:number,p:number[],n:number[],uv:number[]){
 const template=copingCorners??=copingTemplate();
 for(const v of template){
  const x=e.length*v.x,y=.32*v.y,z=.18*v.z;
  p.push(e.x+e.ux*x-e.uz*z,top+.16+y,e.z+e.uz*x+e.ux*z);
  n.push(e.ux*v.nx-e.uz*v.nz,v.ny,e.uz*v.nx+e.ux*v.nz);
  uv.push(v.nx?z/3:x/3,v.ny?z/3:y/3);
 }
}

// Expand one unit box template into a single buffer per detailed wall.
// Preserve geometry. Only selected faces of reviewed surfaces use metric UVs.
function streetTrim(edge:FacadeEdge,base:number,parts:ReturnType<typeof reviewedFrontage>,reviewedPaintResponse:boolean){
 const template=copingCorners??=copingTemplate(),count=template.length*parts.length;
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
 const colors=new Float32Array(count*3),uv=new Float32Array(count*2);
 const color=new T.Color(),{nx,nz}=edge;
 let i=0,j=0;
 for(const part of parts){
  color.setHex(part.color);
  const cx=edge.a[0]+edge.ux*part.u+nx*part.z,cz=edge.a[1]+edge.uz*part.u+nz*part.z;
  // Fold fabric about its own horizontal axis before the wall yaw.
  const c=part.tilt?Math.cos(part.tilt):1,s=part.tilt?Math.sin(part.tilt):0;
  for(const v of template){
   const x=v.x*part.w,y=v.y*part.h,z=v.z*part.d;
   const depth=s*y+c*z,normal=s*v.ny+c*v.nz;
   positions[i]=cx+nz*x+nx*depth;positions[i+1]=base+part.y+c*y-s*z;positions[i+2]=cz-nx*x+nz*depth;
   normals[i]=nz*v.nx+nx*normal;normals[i+1]=c*v.ny-s*v.nz;normals[i+2]=-nx*v.nx+nz*normal;
   // Bake the small falloff below a lintel into the existing vertices.
   // The upper edge of an inclined awning is its inward -Z edge.
   const gain=part.recess?1-part.recess*(.5+(part.tilt?-v.z:v.y)):1;
   colors[i]=color.r*gain;colors[i+1]=color.g*gain;colors[i+2]=color.b*gain;
   const finish=part.surface && (part.surface<=2||reviewedPaintResponse) && (part.surface===4 ? Math.abs(v.ny)>.9 : v.nz>.9)
    ? streetTrimUv(part.surface,
       (part.surface===3 ? .5+v.x*(edge.ux*nz-edge.uz*nx) : v.x+.5)*part.w,
       part.surface===4 ? (v.z+.5)*part.d : (v.y+.5)*part.h)
    : null;
   uv[j++]=finish?.[0]??v.u;uv[j++]=finish?.[1]??v.v;i+=3;
  }
 }
 return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(positions,3))
  .setAttribute('normal',new T.BufferAttribute(normals,3))
  .setAttribute('color',new T.BufferAttribute(colors,3))
  .setAttribute('uv',new T.BufferAttribute(uv,2));
}


type NarrowSillEntry={edge:FacadeEdge;base:number;parts:ReturnType<typeof reviewedFrontage>};
// Battery work slices keep the same stone sill vertices and material, but
// write their ordinary rectangular geometry directly into one buffer. Avoid
// allocating and immediately merging/discarding one typed buffer per facade.
function narrowSillBatch(entries:readonly NarrowSillEntry[]){
 const template=copingCorners??=copingTemplate(),count=template.length*entries.reduce((n,entry)=>n+entry.parts.length,0);
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
 const colors=new Float32Array(count*3),uv=new Float32Array(count*2);
 const tint=new T.Color();
 let i=0,j=0;
 for(const {edge,base,parts} of entries){
  const {nx,nz}=edge;
  for(const part of parts){
   tint.setHex(part.color);
   const cx=edge.a[0]+edge.ux*part.u+nx*part.z,cz=edge.a[1]+edge.uz*part.u+nz*part.z;
   for(const v of template){
    const x=v.x*part.w,y=v.y*part.h,z=v.z*part.d;
    positions[i]=cx+nz*x+nx*z;positions[i+1]=base+part.y+y;positions[i+2]=cz-nx*x+nz*z;
    normals[i]=nz*v.nx+nx*v.nz;normals[i+1]=v.ny;normals[i+2]=-nx*v.nx+nz*v.nz;
    colors[i]=tint.r;colors[i+1]=tint.g;colors[i+2]=tint.b;
    uv[j++]=v.u;uv[j++]=v.v;i+=3;
   }
  }
 }
 return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(positions,3))
  .setAttribute('normal',new T.BufferAttribute(normals,3))
  .setAttribute('color',new T.BufferAttribute(colors,3))
  .setAttribute('uv',new T.BufferAttribute(uv,2));
}

function combine(parts:T.BufferGeometry[]){
 if(parts.length===1)return parts[0];
 const geometry=mergeGeometries(parts,false);
 for(const part of parts)part.dispose();
 if(!geometry)throw Error('Mapped building cell merge failed');
 return geometry;
}

/** Render nearby, complete footprints before their ornament. Indexing the map
 * must not allocate/triangulate the whole region before the first frame. */
export class MappedBuildingCells {
 readonly group=new T.Group();
 private balconyMaterial:T.MeshStandardMaterial;
 private buckets:Bucket[]=[];
 private partyWalls:PartyWalls;
 private dedicatedRoots:T.Group[]=[];
 private frame=0;
 private districts:District[]=[];private districtJobs=new CellWorkQueue();
 private nearbyShells:District[]=[];
 // Small close-up meshes are streamed independently of their supporting walls.
 // A district can be visible with just one of its 128-building batches mounted.
 private mountedWalls=new Map<string,T.Group>();
 hasWall(id:string){
  return !this.dead&&(DEDICATED_ACCESS_BUILDING_IDS.has(id)||this.mountedWalls.get(id)?.visible===true);
 }
 private detailTurn=0;
 private districtCache=new Set<District>();private selectedDistricts=new Set<District>();
 private modularDistricts=new Set<District>();
 private modularShellHigh=false;
 private modularFallbackBytes=0;
 private modularFallbacks=new Map<District,{mesh:T.Mesh;geometry:T.BufferGeometry;bytes:number}>();
 private lookup=new Map<string,Bucket>();private cached=new Set<Bucket>();private selected=new Set<Bucket>();
 private fronts:Front[]=[];private priority?:Bucket;private authoredPriority?:Bucket;private frontViewer={x:Infinity,z:Infinity};
 private jobs=new CellWorkQueue();private viewer={x:Infinity,z:Infinity};private battery?:boolean;private dead=false;
 private finish:EnvironmentMaterials;
 private roof:T.MeshStandardMaterial;
 private facadeAtlas?: ReturnType<typeof installFacadePhotomaterials>;
 get ordinaryPlasterReady(){return this.facadeAtlas?.readyPlaster;}
 setOrdinaryCoating(supported:boolean,high:boolean,manualHigh=false){
  this.facadeAtlas?.setOrdinaryCoating(supported,high);
  // The existing CityRenderer forwards support only for its playable host
  // (never sceneryOnly) and the resolved High tier. A separate explicit manual High opt-in
  // defaults false, including callers in Auto that resolve to High.
  const enabled=supported&&high&&manualHigh&&this.photoFacades&&this.reviewedPaintResponse;
  if(this.modularShellHigh&&!enabled)
   for(const d of this.modularFallbacks.keys())this.releaseModularFallback(d,true);
  this.modularShellHigh=enabled;
 }
 private releaseModularFallback(d:District,restore=false){
  const fallback=this.modularFallbacks.get(d);
  if(fallback){
   if(restore){
    const detailed=fallback.mesh.geometry;
    fallback.mesh.geometry=fallback.geometry;detailed.dispose();
    this.shadowCastersDirty=true;
   }else fallback.geometry.dispose();
   this.modularFallbackBytes-=fallback.bytes;this.modularFallbacks.delete(d);
  }
  this.modularDistricts.delete(d);
 }
 constructor(buildings:any[],private wall:T.MeshStandardMaterial,private glass:T.MeshStandardMaterial,private aged:boolean,loadTextures=true,private photoFacades=true,private reviewedPaintResponse=false,private readonly careerDetail=false){
  this.balconyMaterial=installStreetTrimFinish(new T.MeshStandardMaterial({vertexColors:true,roughness:.82}),reviewedPaintResponse);
  if(photoFacades)installUpperGlass(this.glass);
  if(photoFacades)this.facadeAtlas=installFacadePhotomaterials(this.wall,undefined,loadTextures,undefined,reviewedPaintResponse,false,careerDetail);
  this.finish=new EnvironmentMaterials(loadTextures,true);this.roof=this.finish.create('rough_concrete',0xa5a396);this.roof.vertexColors=true;
  // These observed residential shells are owned by mapped cells, not the
  // base renderer. Resolve before bucketing so silhouettes and close details
  // use the same source height as collision, without changing other buildings.
  buildings=buildings.map(b=>{
   const observed=b.id==='651919189'||b.id==='415633438'||b.id==='1210708943'?OBSERVED_HEIGHTS[b.id]:undefined;
   const estimate=observed??ROOFTOP_HEIGHT_ESTIMATES[b.id as keyof typeof ROOFTOP_HEIGHT_ESTIMATES];
   return estimate?{...b,h:estimate.height,visualHeightSource:estimate.source,heightBasis:estimate.basis}:reviewedBuildingHeight(b,buildings);
  });
  const mapped=buildings.filter(b=>!DEDICATED_ACCESS_BUILDING_IDS.has(String(b.id)));
  this.partyWalls=indexPartyWalls(mapped);
  for(const b of buildings)if(DEDICATED_ACCESS_BUILDING_IDS.has(String(b.id))){const accessShell=this.build([b]);accessShell.userData.osmWay=String(b.id);accessShell.name='Accessible mapped shell: '+b.id;this.dedicatedRoots.push(accessShell);this.group.add(accessShell);}
  const map=new Map<string,Bucket>();
  const districts=new Map<string,District>();
  for(const b of mapped){
   const bounds=[Infinity,Infinity,-Infinity,-Infinity];
   let x=0,z=0;
   for(const p of b.p){
    x+=p[0]/b.p.length;z+=p[1]/b.p.length;
    bounds[0]=Math.min(bounds[0],p[0]);bounds[1]=Math.min(bounds[1],p[1]);
    bounds[2]=Math.max(bounds[2],p[0]);bounds[3]=Math.max(bounds[3],p[1]);
   }
   const bx=Math.floor(x/240)*240+120,bz=Math.floor(z/240)*240+120,cell=bx+':'+bz;
   let bucket=map.get(cell);
   if(!bucket){bucket={x:bx,z:bz,buildings:[],used:0};map.set(cell,bucket);}
   bucket.buildings.push(b);
   if(b.reviewedWall!=null&&b.reviewedElevation!=null){
    for(const edge of [b.reviewedElevation].flat()){
     const a=b.p[edge],end=b.p[(edge+1)%b.p.length];
     if(a&&end)this.fronts.push({bucket,a,b:end});
    }
   }
   for(const edge of delijorgjiObservedEdges(b)){
    const a=b.p[edge],end=b.p[(edge+1)%b.p.length];
    if(a&&end)this.fronts.push({bucket,a,b:end});
   }
   const key=Math.floor(x/960)+':'+Math.floor(z/960);
   if(!districts.has(key))districts.set(key,{key,buildings:[],used:0,bounds:[Infinity,Infinity,-Infinity,-Infinity]});
   const d=districts.get(key)!;
   d.bounds[0]=Math.min(d.bounds[0],bounds[0]);d.bounds[1]=Math.min(d.bounds[1],bounds[1]);
   d.bounds[2]=Math.max(d.bounds[2],bounds[2]);d.bounds[3]=Math.max(d.bounds[3],bounds[3]);
   d.buildings.push({building:b,bounds,order:spread(x)|(spread(z)<<1)});
  }
  this.districts=[...districts.values()];
  this.lookup=map;this.buckets=[...map.values()];this.group.name='Tirana:streamed-building-cells';
  this.group.userData={ready:false,pendingDistricts:0,loadedDistricts:0,radius:SHELL_RADIUS};
 }
 private shellCasters=new Set<T.Mesh>();
 private shadowViewer:Point={x:Infinity,z:Infinity};
 private shadowCastersDirty=true;
 private updateShellShadows(viewer:Point,battery:boolean){
  if(!this.shadowCastersDirty&&viewerDistance(viewer,this.shadowViewer)<SHELL_SHADOW_RESAMPLE**2)return;
  this.shadowViewer={...viewer};this.shadowCastersDirty=false;
  const next=new Set<T.Mesh>();
  if(!battery){
   const batches:{mesh:T.Mesh;distance:number;triangles:number}[]=[];
   for(const district of this.selectedDistricts){
    if(!district.root?.visible||distanceToBounds(viewer,district.bounds)>SHELL_SHADOW_RANGE)continue;
    for(const child of district.root.children){
     if(!(child instanceof T.Mesh))continue;
     const bounds=child.geometry.boundingBox;
     if(!bounds)continue;
     const distance=distanceToBounds(viewer,[bounds.min.x,bounds.min.z,bounds.max.x,bounds.max.z]);
     if(distance>SHELL_SHADOW_RANGE)continue;
     const triangles=(child.geometry.index?.count??child.geometry.getAttribute('position').count)/3;
     batches.push({mesh:child,distance,triangles});
    }
   }
   let triangles=0;
   batches.sort((a,b)=>a.distance-b.distance);
   for(const batch of batches){
    if(next.size>=SHELL_SHADOW_BATCHES)break;
    if(triangles+batch.triangles>SHELL_SHADOW_TRIANGLES)continue;
    triangles+=batch.triangles;next.add(batch.mesh);
   }
  }
  for(const mesh of this.shellCasters)if(!next.has(mesh))mesh.castShadow=false;
  for(const mesh of next)mesh.castShadow=true;
  this.shellCasters=next;
 }
 private *buildDistrict(d:District):Generator<void,void>{
  const root=new T.Group();root.name=`Mapped block silhouettes ${d.key}`;
  // Freeze the anchor per job: changing camera position must not reorder or
  // duplicate an in-progress batch. Never split the polygon or its courtyard.
  const footprints=shellOrder(d,this.viewer);
  const panelBudget:OrdinaryShellBudget|undefined=this.modularShellHigh&&this.modularDistricts.size<MODULAR_DISTRICT_LIMIT?{remaining:1}:undefined;
  if(panelBudget)this.modularDistricts.add(d);
  try{
   // Same maximum geometry size and completed draw count as before. Publish
   // each finished batch now, rather than leaving the whole district empty
   // until its farthest buildings finish generating.
   for(let start=0;start<footprints.length;start+=128){
    const positions:number[]=[],colors:number[]=[],facades=this.photoFacades?[]:undefined,windows=this.photoFacades?[]:undefined;
    // Keep isolated singletons on the direct path.
    const batch:ShellBatch|undefined=footprints.length-start>1?{indices:[],normals:[],uv:[],careerDetail:this.careerDetail}:undefined;
    const panelBefore=panelBudget?.remaining;
    const end=Math.min(start+128,footprints.length);
    const publish=(mesh:T.Mesh,to:number)=>{
     mesh.receiveShadow=true;mesh.geometry.computeBoundingBox();
     if(!mesh.parent)root.add(mesh);
     this.shadowCastersDirty=true;
     if(!d.root){d.root=root;root.visible=this.selectedDistricts.has(d);this.group.add(root);this.districtCache.add(d);}
     for(let i=start;i<to;i++)this.mountedWalls.set(String(footprints[i].building.id),root);
    };
    let firstMesh:T.Mesh|undefined;
    for(let i=start;i<end;i++){
     appendBuildingShell(footprints[i].building,positions,colors,facades,windows,this.partyWalls,batch,undefined,this.reviewedPaintResponse,this.modularShellHigh&&footprints[i].distance<=330?panelBudget:undefined);
     if((i-start)%8===7&&end!==8){
      // The typed attributes are a snapshot. Keep accumulating in the same
      // arrays and swap the geometry in place once the full batch is ready.
      // A modular panel needs its downgrade fallback before it can be shown.
      if(i===7&&end>8&&footprints[0].distance<=FIRST_SHELL_RADIUS&&panelBefore===panelBudget?.remaining){
       firstMesh=new T.Mesh(shellGeometry(positions,colors,facades,windows,batch),this.wall);
       publish(firstMesh,i+1);
      }
      yield;
     }
    }
    let geometry:T.BufferGeometry|undefined,fallback:T.BufferGeometry|undefined,fallbackBytes=0;
    if(batch&&panelBefore===1&&panelBudget?.remaining===0){
     // Keep the original batch as a bounded inactive CPU fallback so a
     // downgrade swaps the *same* mesh immediately, without missing walls.
     // Never widen a whole batch to Uint32 for this visual pilot.
     const upperBytes=positions.length/3*41+batch.indices.length*2;
     const retain=this.modularShellHigh&&!batch.indices.some(i=>i>=65535)&&
       upperBytes<=MODULAR_FALLBACK_CELL_BYTES&&this.modularFallbackBytes+upperBytes<=MODULAR_FALLBACK_TOTAL_BYTES;
     if(!retain){
      // Reject this whole district pilot; rebuild the old representation
      // using the same incremental cadence and existing buffers.
      positions.length=colors.length=batch.indices.length=batch.normals.length=batch.uv.length=0;
      if(facades)facades.length=0;if(windows)windows.length=0;
      panelBudget.remaining=-1;
      for(let i=start;i<Math.min(start+128,footprints.length);i++){
       appendBuildingShell(footprints[i].building,positions,colors,facades,windows,this.partyWalls,batch,undefined,this.reviewedPaintResponse);
       if((i-start)%8===7)yield;
      }
     }else{
      const p:number[]=[],c:number[]=[],f=facades?[]:undefined,w=windows?[]:undefined;
      const plainBatch:ShellBatch={indices:[],normals:[],uv:[],careerDetail:this.careerDetail};
      for(let i=start;i<Math.min(start+128,footprints.length);i++){
       appendBuildingShell(footprints[i].building,p,c,f,w,this.partyWalls,plainBatch,undefined,this.reviewedPaintResponse);
       if((i-start)%8===7)yield;
      }
      const plain=shellGeometry(p,c,f,w,plainBatch);
      fallbackBytes=Object.values(plain.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)+(plain.index?.array.byteLength??0);
      // Other generators or a tier transition may have run between yields.
      if(this.modularShellHigh&&fallbackBytes<=MODULAR_FALLBACK_CELL_BYTES&&this.modularFallbackBytes+fallbackBytes<=MODULAR_FALLBACK_TOTAL_BYTES){
       plain.computeBoundingBox();fallback=plain;
      }else{panelBudget.remaining=-1;geometry=plain;}
     }
    }
    const complete=geometry??shellGeometry(positions,colors,facades,windows,batch);
    const mesh=firstMesh??new T.Mesh(complete,this.wall);
    if(firstMesh){
     const initial=mesh.geometry;
     mesh.geometry=complete;
     initial.dispose();
    }
    if(fallback){
     this.modularFallbacks.set(d,{mesh,geometry:fallback,bytes:fallbackBytes});
     this.modularFallbackBytes+=fallbackBytes;
    }
    publish(mesh,end);
    yield;
   }
   d.ready=true;this.trimDistrictCache();
  }finally{
   if(panelBudget?.remaining||!d.ready)this.modularDistricts.delete(d);
   if(!d.ready){if(d.root===root)this.releaseDistrict(d);else{this.releaseModularFallback(d);this.release(root);}}
  }
 }
 private selectDistricts(viewer:{x:number;z:number},detailRadius:number){
  const selected=this.districts.filter(d=>distanceToBounds(viewer,d.bounds)<=SHELL_RADIUS)
   .sort((a,b)=>distanceToBounds(viewer,a.bounds)-distanceToBounds(viewer,b.bounds));
  this.selectedDistricts=new Set(selected);this.shadowCastersDirty=true;
  // A 240 m detail cell can extend 170 m from its centre. Wait until all
  // shells under the local cells exist so trim never appears in mid-air.
  this.nearbyShells=selected.filter(d=>distanceToBounds(viewer,d.bounds)<=detailRadius+170);
  for(const d of selected)d.used=this.frame;
  this.districtJobs.sync(selected.filter(d=>!d.ready).map(d=>({
   key:d.key,startFirst:!d.root&&distanceToBounds(viewer,d.bounds)<=FIRST_SHELL_RADIUS,
   create:()=>this.buildDistrict(d)
  })));
  for(const d of this.districtCache){
   d.root!.visible=this.selectedDistricts.has(d);
   if(!d.root!.visible&&distanceToBounds(viewer,d.bounds)>RETAIN_RADIUS)this.releaseDistrict(d);
  }
  this.trimDistrictCache();
 }
 private trimDistrictCache(){
  const stale=[...this.districtCache].filter(d=>!this.selectedDistricts.has(d)).sort((a,b)=>a.used-b.used);
  while(this.districtCache.size>DISTRICT_CACHE&&stale.length)this.releaseDistrict(stale.shift()!);
 }
 private releaseDistrict(d:District){
  this.releaseModularFallback(d);
  if(d.root){
   for(const {building} of d.buildings){
    const id=String(building.id);
    if(this.mountedWalls.get(id)===d.root)this.mountedWalls.delete(id);
   }
   this.release(d.root);
  }
  d.root=undefined;d.ready=false;this.districtCache.delete(d);
 }
 build(buildings:any[],detailOnly=false,indexGlass=false,surroundBudget:OrdinarySurroundBudget={remaining:0}){
  const group=new T.Group(),shells:T.BufferGeometry[]=[],windows:T.BufferGeometry[]=[],roofs:T.BufferGeometry[]=[],balconyTrim:T.BufferGeometry[]=[];
  const siteParts:T.BufferGeometry[]=[];
  const stoneSillEntries:NarrowSillEntry[]=[];
  const copingPositions:number[]=[],copingNormals:number[]=[],copingUvs:number[]=[];
  const indices:number[]=[],pane=indexGlass?indexedPane:expandedPane;
  const windowPositions:number[]=[],windowNormals:number[]=[],windowUvs:number[]=[],bayCodes:number[]=[];
  const putGlass=(edge:FacadeEdge,x:number,y:number,z:number,halfW:number,halfH:number,code:number)=>{
   // One buffer for the cell, instead of a geometry and merge per window.
   if(indexGlass){
    const k=bayCodes.length;
    indices.push(k,k+1,k+2,k+1,k+3,k+2);
   }
   for(const [sx,sy,tu,tv] of pane){
     windowPositions.push(x+edge.nz*sx*halfW,y+sy*halfH,z-edge.nx*sx*halfW);
     windowNormals.push(edge.nx,0,edge.nz);windowUvs.push(tu,tv);bayCodes.push(code);
   }
  };
  // Only expand the short batch containing a stepped building. Both tiers
  // keep their original ground plane even when their outlines differ.
  if(buildings.some(b=>b.id==='1264125166'))buildings=buildings.flatMap(b=>splitRestaurant(b)??b);
  for(const source of buildings){
   const original=resolveExterior(source);
   const base=buildingGround(original.foundation??original),b={...original,h:original.h+base,minHeight:(original.minHeight||0)+base};
   const gabled=hasSelimGable(original);
   if(!detailOnly&&gabled){
    // Use the same pitched shell in standalone previews and streamed districts.
    const positions:number[]=[],colors:number[]=[],classes=this.photoFacades?[]:undefined;
    appendBuildingShell(original,positions,colors,classes,undefined,undefined,undefined,base);
    const windows=classes?new Array(positions.length/3*4).fill(0):undefined;
    shells.push(shellGeometry(positions,colors,classes,windows));
   }else if(!detailOnly){
   const shape=new T.Shape(b.p.map((p:number[])=>new T.Vector2(p[0],-p[1])));
   for(const h of b.holes??[])shape.holes.push(new T.Path(h.map((p:number[])=>new T.Vector2(p[0],-p[1]))));
   const geo=new T.ExtrudeGeometry(shape,{depth:Math.max(.1,b.h-(b.minHeight||0)),bevelEnabled:false,steps:1}).rotateX(-Math.PI/2).translate(0,b.minHeight||0,0);
   const pos=geo.getAttribute('position'),normal=geo.getAttribute('normal'),uv=geo.getAttribute('uv');
   const wallColor=sourceBuildingColour(b),roofColor=sourceBuildingColour(original,false);
   const colors=new Float32Array(pos.count*3);
   for(let i=0;i<pos.count;i++){
    uv.setXY(i,...buildingSurfaceUV(pos.getX(i),pos.getY(i),pos.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i)));
    const horizontal=Math.abs(normal.getY(i))>.5;
    const shade=horizontal?.72:.84+.16*Math.min(1,(pos.getY(i)-(b.minHeight||0))/2.2);
    const color=horizontal?roofColor:wallColor;
    colors[i*3]=color.r*shade;colors[i*3+1]=color.g*shade;colors[i*3+2]=color.b*shade;
   }
   if(this.photoFacades){
    const classes=new Uint8Array(pos.count);
    const side=sourceSurfaceClass(original),top=sourceSurfaceClass(original,true);
    if(side||top)for(let i=0;i<pos.count;i++)classes[i]=Math.abs(normal.getY(i))>.5?top:side;
    geo.setAttribute('cityFacadeClass',new T.Uint8BufferAttribute(classes,1));
    geo.setAttribute('cityWindow',new T.Uint16BufferAttribute(new Uint16Array(pos.count*4),4,true));
   }
   geo.setAttribute('color',new T.BufferAttribute(colors,3));shells.push(geo);
   }
   // Finish the existing authored shell height without changing source metadata.
   // A missing surveyed height is not an unfinished/under-construction building.
   if(b.siteUnderConstruction){
    const work=siteFormwork(b);if(work)siteParts.push(work);
    continue;
   }
   if(allRoof(original)||b.tags?.['building:levels']==='0'||b.tags?.building==='construction'||b.tags?.construction||
      b.tags?.building==='roof'||b.tags?.building==='ruins'||b.tags?.building==='bridge')continue;
   // The pitched roof is part of the district shell. A flat concrete
   // topping and coping here would cut through all four of its eaves.
   if(detailOnly&&housingProfile(original)?.kind==='house'&&mappedHouseRoof(original))continue;
   // A generic concrete overlay used to hide the source-coloured cap at
   // close range. Keep the cap itself visible for explicitly tagged roofs.
   if(!gabled&&!taggedRoofColour(original)){
    const tint=ordinaryRoofTint(original);
    // Rough concrete is a 1.2 m-wide CC0 photographic scan, not a 3 m slab.
    // Restore pore scale solely on the existing anonymous flat-roof gate;
    // keep authored/civic/nonordinary caps, parapets, and coarse shells intact.
    const roof=surfaceGeometry([b.p,...(b.holes??[])],b.h+.018,tint?1.2:3);
    const cap=roof.toNonIndexed();roof.dispose();
    if(tint){
     const rgb=new Uint8Array(cap.getAttribute('position').count*3);
     for(let i=0;i<rgb.length;i+=3)rgb.set(tint,i);
     cap.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true));
    }
    roofs.push(cap);
   }
   const coping=this.photoFacades && upperWallEligible(original);
   const shapeTag=b.tags?.['roof:shape']||b.roofShape;
   const edges=facadeEdges(b.p);
   if(!gabled&&(!shapeTag||shapeTag==='flat'))for(const edge of edges){
     if(edge.length<1||coveredTo(this.partyWalls.get(edge.a),base)>=original.h-.02)continue;
     if(coping){roofs.push(parapetTrim(edge,b.h));continue;}
     appendCoping(edge,b.h,copingPositions,copingNormals,copingUvs);
   }
   if(housingProfile(b)||this.aged&&AGED_HOUSING_IDS.has(String(b.id)))continue;
   const character=cityFacadeCharacter(original);
   const storeys=windowRows(original);
   const bareEdge=this.photoFacades&&storeys.length===1?bareLowRiseEdge(original,storeys,character):-1;
   const finish=this.photoFacades ? facadeFinish(original,character,storeys[0]) || lowRiseFinish(original,storeys) : 0;
   const front=lowRiseFront(original,finish);
   const street=coping && storeys.length>1 && (finish&16) && streetLevelFit(original);
   const ordinarySills=this.photoFacades&&ordinarySillEligible(original,storeys,edges.map(edge=>edge.length),character);
   const ordinarySurrounds=ordinarySills&&reserveOrdinarySurround(surroundBudget,ordinarySurroundPaneCount(original,storeys,edges.map(edge=>edge.length),character));
   const lanaEdges=delijorgjiObservedEdges(original);
   for(const edge of edges){
    const covered=coveredTo(this.partyWalls.get(edge.a),base);
    const lana=lanaEdges.length?delijorgjiElevation(original,edge,storeys,covered):undefined;
    const details:ReturnType<typeof reviewedFrontage> = lana?.length?lana:original.reviewedWall!=null?reviewedFrontage(original,edge,storeys,this.reviewedPaintResponse):gorenjeBalconyParts(original,edge,storeys,this.reviewedPaintResponse);
    if(details.length&&(original.reviewedElevation!=null||lana?.length)){
     balconyTrim.push(streetTrim(edge,base,details,this.reviewedPaintResponse));
     // Keep observed glazing inside its physical frame. Do not light trim,
     // solid shades or the wall backing. Reuse the existing city glass batch.
     if(this.photoFacades)for(const part of details){
      if(!part.bay)continue;
      const depth=part.z+part.d/2+.009;
      const x=edge.a[0]+edge.ux*part.u+edge.nx*depth;
      const z=edge.a[1]+edge.uz*part.u+edge.nz*depth;
      putGlass(edge,x,base+part.y,z,part.w/2,part.h/2,part.bay);
     }
    }else for(const part of details){
     const box=new T.BoxGeometry(part.w,part.h,part.d);
     const trim=box.toNonIndexed();box.dispose();
     if(part.surface===1||part.surface===5||part.surface===6){
      const uv=trim.getAttribute('uv'),normal=trim.getAttribute('normal');
      for(let i=0;i<uv.count;i++)if(normal.getZ(i)>.9){
       const u=uv.getX(i),v=uv.getY(i);
       uv.setXY(i,...streetTrimUv(part.surface,part.surface!==6?part.w*u:u,part.surface!==6?part.h*v:v));
      }
     }
     trim.rotateY(edge.yaw).translate(edge.a[0]+edge.ux*part.u+edge.nx*part.z,base+part.y,edge.a[1]+edge.uz*part.u+edge.nz*part.z);
     const color=new T.Color(part.color),rgb=new Float32Array(trim.getAttribute('position').count*3);
     for(let i=0;i<rgb.length;i+=3){rgb[i]=color.r;rgb[i+1]=color.g;rgb[i+2]=color.b;}
     trim.setAttribute('color',new T.BufferAttribute(rgb,3));balconyTrim.push(trim);
    }
    const entrance=front?.start===edge.a?front:undefined;
    const ordinary=entrance??regionalWindowBayDimensions(edge.length,character);
    const narrow=!entrance&&this.photoFacades&&!details.length&&!ordinary.columns?
     narrowFacadeBay(original,storeys,edge.length,character,original.p.indexOf(edge.a)===bareEdge&&bareEdge>=0,this.careerDetail):null;
    const {columns,glassWidth}=narrow??ordinary;if(!columns)continue;
    const stoneSills:ReturnType<typeof reviewedFrontage>=[];
    const first=firstExposedRow(storeys,covered);
    // Two existing service tiers remain at Lana Park. Other reviewed
    // elevations keep their existing ground-floor rule.
    const end=lana?.length?2:original.reviewedElevation!=null&&details.length&&!details[0].keepPanes?1:storeys.length;
    for(let floor=first;floor<end;floor++)for(let j=0;j<columns;j++){
     const row=storeys[floor];
     const code=street && floor===0 ? streetPaneCode(finish,j) : paneCode(finish,j,floor);
     const u=entrance?(j+.5-entrance.inset)*entrance.pitch:(j+.5)*edge.length/columns;
     const x=edge.a[0]+edge.ux*u+edge.nx*.055,z=edge.a[1]+edge.uz*u+edge.nz*.055,y=base+row.y,halfW=glassWidth/2,halfH=regionalWindowHeight(row.height,character)/2;
     putGlass(edge,x,y,z,halfW,halfH,code);
     // Shallow stone lip below the already projected pane, in the existing
     // merged trim batch. It neither adds a collider nor covers the glass.
     const ordinarySill=ordinarySills&&!narrow&&!details.length&&ordinary.columns>0&&row.y-halfH>2.2&&row.y-halfH-.0765>covered+.02;
     if((narrow&&row.y-halfH>.14)||ordinarySill)stoneSills.push({u,y:row.y-halfH-.039,z:.065,w:glassWidth+.16,h:.075,d:.15,color:0xc6bcac});
     // Three outside edges, no overlap with the existing pane (including
     // its shader-authored rim). The pane is .055m forward of the wall and
     // the external rim projects to .105m, so this creates a physical reveal.
     // Use the same sill batch/material; no new draw or texture allocation.
     if(ordinarySill&&ordinarySurrounds&&glassWidth>=.6&&halfH>=.3){
      const w=.06,z=.05,d=.11,color=0xc6bcac;
      // Finish the two jambs exactly on the sill top and lintel underside.
      const bottom=row.y-halfH-.0015,top=row.y+halfH;
      for(const sign of [-1,1])stoneSills.push({u:u+sign*(halfW+w/2),y:(bottom+top)/2,z,w,h:top-bottom,d,color});
      stoneSills.push({u,y:top+w/2,z,w:glassWidth+2*w,h:w,d,color});
     }
    }
    if(stoneSills.length){
     if(this.battery===true||ordinarySills&&!narrow)stoneSillEntries.push({edge,base,parts:stoneSills});
     else balconyTrim.push(streetTrim(edge,base,stoneSills,this.reviewedPaintResponse));
    }
   }
  }
  if(stoneSillEntries.length)balconyTrim.push(narrowSillBatch(stoneSillEntries));
  if(copingPositions.length)roofs.push(new T.BufferGeometry()
   .setAttribute('position',new T.Float32BufferAttribute(copingPositions,3))
   .setAttribute('normal',new T.Float32BufferAttribute(copingNormals,3))
   .setAttribute('uv',new T.Float32BufferAttribute(copingUvs,2)));
  if(windowPositions.length)windows.push(new T.BufferGeometry().setIndex(indexGlass?indices:null).setAttribute('position',new T.Float32BufferAttribute(windowPositions,3)).setAttribute('normal',new T.Float32BufferAttribute(windowNormals,3)).setAttribute('uv',new T.Uint8BufferAttribute(windowUvs,2)).setAttribute('cityBay',new T.Uint8BufferAttribute(bayCodes,1)));
  // Untouched parapets, caps and explicit/non-ordinary roofs stay neutral
  // under the same material. Merge requires identical normalized attributes.
  for(const roof of roofs)if(!roof.getAttribute('color')){
   const rgb=new Uint8Array(roof.getAttribute('position').count*3).fill(255);
   roof.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true));
  }
  for(const [parts,material,detail] of [[shells,this.wall,false],[windows,this.glass,true],[roofs,this.roof,false]] as const){
   if(!parts.length)continue;const geo=combine(parts);
   const mesh=new T.Mesh(geo,material);mesh.castShadow=!detail;mesh.receiveShadow=true;mesh.userData.windows=detail;group.add(mesh);
  }
  if(siteParts.length){
   const geo=combine(siteParts);
   const mesh=new T.Mesh(geo,this.balconyMaterial);mesh.receiveShadow=true;mesh.name='Tirana construction formwork';group.add(mesh);
  }
  if(balconyTrim.length){
   const geo=combine(balconyTrim);
   const mesh=new T.Mesh(geo,this.balconyMaterial);mesh.receiveShadow=true;mesh.name='Tirana street balconies and window bands';group.add(mesh);
  }
  return group;
 }
 private *coarse(bucket:Bucket):Generator<void,void>{
  const root=new T.Group();root.name=`Building details ${bucket.x}:${bucket.z}`;bucket.root=root;
  this.group.add(root);this.cached.add(bucket);root.visible=this.selected.has(bucket);
 }
 private *details(bucket:Bucket):Generator<void,void>{
  // Each sub-batch limits work and bounds allocations to a few building walls.
  const root=new T.Group();
  try{
   // One bounded visual budget across all incremental slices. Allocation is
   // source-order deterministic, independent of Battery/High cache settings.
   const surroundBudget={remaining:ORDINARY_SURROUND_CELL_PANES};
   for(let i=0;i<bucket.buildings.length;i+=3){root.add(this.build(bucket.buildings.slice(i,i+3),true,true,surroundBudget));yield;}
   const batches=new Map<T.Material,T.BufferGeometry[]>();
   root.traverse(o=>{if(o instanceof T.Mesh){const material=o.material as T.Material;if(!batches.has(material))batches.set(material,[]);batches.get(material)!.push(o.geometry);}});
   root.clear();
   // The visibility/shadow pass ran before this generator advanced. Apply
   // the same anchored policy now so stationary users see the completed
   // detail's intended shadows without waiting for a later camera move.
   const castDetailShadow=this.battery===false&&viewerDistance(this.viewer,bucket)<240**2;
   for(const [material,parts] of batches){
    const mesh=new T.Mesh(combine(parts),material);mesh.castShadow=castDetailShadow;mesh.receiveShadow=true;root.add(mesh);
   }
   bucket.detail=root;bucket.root?.add(root);
  }finally{if(bucket.detail!==root)this.release(root);}
 }
 private pickFront(viewer:Point){
  let near:Bucket|undefined,best=FRONT_RANGE**2;
  // The short list comes from archive-matched authored edges, not all
  // buildings. Keep within an existing battery detail root (240 m with
  // at most 45 m between ordinary scans); never extend the city radius.
  for(const front of this.fronts){
   if(viewerDistance(viewer,front.bucket)>FRONT_CELL_LIMIT**2)continue;
   const distance=frontDistance(viewer,front);
   if(distance<best){best=distance;near=front.bucket;}
  }
  return near;
 }
 private pickContainingDetail(viewer:Point,detailRadius:number){
  // In Battery, a 240 m cell corner is outside the normal 150 m job radius.
  // Reuse only the current visible cell and the existing shell dependency.
  const key=Math.floor(viewer.x/240)*240+120+':'+(Math.floor(viewer.z/240)*240+120);
  const b=this.lookup.get(key);
  if(!b||!this.selected.has(b)||!b.root?.visible||b.detail||
     viewerDistance(this.viewer,b)<detailRadius**2||viewerDistance(viewer,b)>=240**2)return undefined;
  const districtKey=Math.floor(b.x/960)+':'+Math.floor(b.z/960);
  return this.nearbyShells.some(d=>d.key===districtKey)?b:undefined;
 }
 private syncDetailJobs(detailRadius:number){
  const tasks:{key:string;create:()=>Generator<void,void>}[]=[];
  const enqueue=(b:Bucket)=>tasks.push({key:b.x+":"+b.z+":detail",create:()=>this.details(b)});
  if(this.priority&&this.selected.has(this.priority)&&this.priority.root&&!this.priority.detail)enqueue(this.priority);
  for(const b of this.selected)if(b!==this.priority&&b.root&&!b.detail&&viewerDistance(this.viewer,b)<detailRadius**2)enqueue(b);
  this.jobs.sync(tasks);
 }
 update(viewer:{x:number;z:number},battery:boolean){
  if(this.dead)return;
  const settingsChanged=this.battery!==battery, previousPriority=this.priority;
  const detailRadius=battery?150:330;
  if(settingsChanged||battery&&viewerDistance(viewer,this.frontViewer)>=FRONT_RECHECK**2){
   this.frontViewer={x:viewer.x,z:viewer.z};
   this.authoredPriority=battery?this.pickFront(viewer):undefined;
  }
  if(settingsChanged||viewerDistance(viewer,this.viewer)>45**2){
   this.viewer={x:viewer.x,z:viewer.z};this.battery=battery;this.frame++;
   this.selectDistricts(viewer,detailRadius);
   const radius=battery?CITY_RADIUS.battery:CITY_RADIUS.high,selected:Bucket[]=[],distance=(b:Bucket)=>(b.x-viewer.x)**2+(b.z-viewer.z)**2;
   for(let x=Math.floor((viewer.x-radius)/240);x<=Math.floor((viewer.x+radius)/240);x++)for(let z=Math.floor((viewer.z-radius)/240);z<=Math.floor((viewer.z+radius)/240);z++){
    const b=this.lookup.get(`${x*240+120}:${z*240+120}`);if(b&&distance(b)<(radius+170)**2)selected.push(b);
   }
   selected.sort((a,b)=>distance(a)-distance(b));this.selected=new Set(selected);
   for(const b of selected){b.used=this.frame;if(!b.root&&distance(b)<(battery?240:420)**2)this.coarse(b).next();}
   this.priority=this.authoredPriority??(battery?this.pickContainingDetail(viewer,detailRadius):undefined);
   this.syncDetailJobs(detailRadius);
   for(const b of this.cached){b.root!.visible=this.selected.has(b);if(b.detail)b.detail.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=!battery&&distance(b)<240**2;});if(b.detail)b.detail.visible=distance(b)<(battery?240:420)**2;}
   const stale=[...this.cached].filter(b=>!this.selected.has(b)).sort((a,b)=>a.used-b.used);
   while(this.cached.size>(battery?CITY_CACHE.battery:CITY_CACHE.high)&&stale.length){const b=stale.shift()!;this.release(b.root!);b.root=undefined;b.detail=undefined;this.cached.delete(b);}
   // Close detail has a separate cache; distant shells retain no window meshes.
   for(const b of this.cached)if(b.detail&&distance(b)>600**2){this.release(b.detail);b.detail=undefined;}
  }else{
   this.priority=this.authoredPriority??(battery?this.pickContainingDetail(viewer,detailRadius):undefined);
   if(this.priority!==previousPriority)this.syncDetailJobs(detailRadius);
  }
  // Spend at most one in five streaming slices on nearby detail while
  // distant districts load. Both queues still share one frame allowance.
  const detail=!this.districtJobs.length||
   (this.jobs.length>0&&this.nearbyShells.every(d=>d.ready)&&this.detailTurn++%5===0);
  runCityWork(detail?this.jobs:this.districtJobs,battery);
  this.updateShellShadows(viewer,battery);
  if(this.cached.size>(battery?CITY_CACHE.battery:CITY_CACHE.high)){
   const stale=[...this.cached].filter(b=>!this.selected.has(b)).sort((a,b)=>a.used-b.used);
   while(this.cached.size>(battery?CITY_CACHE.battery:CITY_CACHE.high)&&stale.length){const b=stale.shift()!;this.release(b.root!);b.root=undefined;b.detail=undefined;this.cached.delete(b);}
  }
  const loadedDistricts=[...this.selectedDistricts].filter(d=>d.ready).length;
  this.group.userData={cachedCells:this.cached.size,pendingJobs:this.jobs.length,
   cachedDistricts:this.districtCache.size,loadedDistricts,pendingDistricts:this.selectedDistricts.size-loadedDistricts,
   ready:loadedDistricts===this.selectedDistricts.size,radius:SHELL_RADIUS};
 }
 /** Startup reuses only the existing eligible containing cell. */
 prepareInitialLocalDetail(viewer:Point,battery:boolean):'pending'|'ready'|'not-needed'{
  if(this.dead)return 'not-needed';
  this.update(viewer,battery);
  const key=Math.floor(viewer.x/240)*240+120+':'+(Math.floor(viewer.z/240)*240+120);
  const b=this.lookup.get(key);
  if(!b||!this.selected.has(b)||!b.root?.visible)return 'not-needed';
  if(b.detail)return 'ready';
  return b===this.priority||viewerDistance(this.viewer,b)<(battery?150:330)**2?'pending':'not-needed';
 }
 private release(root:T.Group){root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});root.clear();root.removeFromParent();}
 dispose(){
  if(this.dead)return;
  this.dead=true;
  this.facadeAtlas?.dispose();this.balconyMaterial.dispose();
  for(const mesh of this.shellCasters)mesh.castShadow=false;this.shellCasters.clear();
  this.nearbyShells=[];this.districtJobs.dispose();this.jobs.dispose();this.finish.dispose();
  for(const d of this.districtCache)this.releaseDistrict(d);
  this.districts=[];this.selectedDistricts.clear();this.modularDistricts.clear();
  this.modularFallbacks.clear();this.modularFallbackBytes=0;this.modularShellHigh=false;
  for(const b of this.buckets)if(b.root)this.release(b.root);
  this.buckets=[];this.fronts=[];this.priority=undefined;this.cached.clear();this.selected.clear();this.lookup.clear();
  this.partyWalls=new WeakMap();
  for(const root of this.dedicatedRoots)this.release(root);
  this.dedicatedRoots=[];this.group.removeFromParent();
 }
}
