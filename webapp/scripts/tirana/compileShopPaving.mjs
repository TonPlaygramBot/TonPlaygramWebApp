import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../../src/games/tirana-street-life/districtShops.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {CITY_COMPLETION} from '../../src/games/tirana-city-completion/data.mjs';
import {MAPPED_TREES} from '../../src/games/tirana-city-source/registry.mjs';
import {CANOPY_TREES} from '../../src/games/tirana-street-life/canopyRegistry.mjs';
import {HYDROGRAPHY} from '../../src/games/tirana-environment/hydrography.mjs';
import {BANK_WIDTH} from '../../src/games/tirana-environment/riverShapeCore.mjs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../../src/games/tiranastreets/shared/urbanBounds.mjs';
import {writeFileSync} from 'node:fs';
import clipping from 'polygon-clipping';
import {Earcut} from 'three/src/extras/Earcut.js';
import {bounds,inside,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {roadRing,roadBendCaps,generatedPavingRing} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';
import {pavementFrame} from '../../src/games/tirana-environment/pavementFinish.mjs';
import {SKENDERBEJ_GREEN_RINGS} from '../../src/games/tirana-environment/skenderbejGardenData.mjs';
import {urbanDistance} from '../../src/games/tirana-east/terrainCore.mjs';

import {CLIPPED_WALL_PANELS} from '../../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';

// Offline only. Infer a short apron along the facade normal, up to the actual
// *outer* edge of a sidewalk. Preserve walkways running between shop and street.
const fronts=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES,
 ...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts];
const host=new Map(WORLD.buildings.map(b=>[b.id,b]));
const valid=fronts.filter(f=>host.has(f.buildingId)&&f.name&&f.width>=2&&f.width<=10&&
 !f.visualStyle&&!f.facadeEntrance&&!['fuel','car_wash','parking'].includes(f.kind)&&
 pointInUrbanBounds(f,12)&&urbanDistance(f.x,f.z)===0);
const shops=spatialIndex(valid,f=>[f.x,f.z,f.x,f.z],24);
const caps=roadBendCaps(WORLD.roads);
const surfaces=[];
function add(ring,road,holes=[]){
 if(ring?.length>=3)surfaces.push({ring,road,mask:[ring,...holes],box:bounds(ring)});
}
for(const road of WORLD.roads){
 if(road.tunnel)continue;
 const paving=generatedPavingRing(road,caps);
 add(paving??roadRing(road,road.w+.08,.1,caps),paving?road:null);
}
for(const b of [...WORLD.buildings,...CITY_COMPLETION.parking,...CITY_COMPLETION.greenAreas])add(b.p,null,b.holes);
for(const ring of WORLD.parks)add(ring);
for(const [,ring] of SKENDERBEJ_GREEN_RINGS)add(ring);
for(const w of WORLD.waterAreas)for(const p of w.polygons)add(p.outer);
for(const p of HYDROGRAPHY.paths)for(let i=1;i<p.line.length;i++){
 const pad=p.lana?BANK_WIDTH:1;
 add(roadRing({a:p.line[i-1],b:p.line[i],w:p.width+2*pad},p.width+2*pad,pad));
}
const nearby=spatialIndex(surfaces,s=>s.box,32);
const trees=spatialIndex([...MAPPED_TREES,...CANOPY_TREES,...CITY_COMPLETION.trees,...CITY_COMPLETION.shrubs],
 t=>[t.x,t.z,t.x,t.z],24);
// Residential yards are separate, even if the shop is on the same building.
// Reject the whole inferred path at a boundary, including gate openings.
const walls=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS]
 .map(([,,ax,az,bx,bz])=>[[ax,az],[bx,bz]]);
for(const [ax,az,bx,bz] of RESIDENTIAL_YARD_ROWS)walls.push([[ax,az],[bx,bz]]);
const boundaries=spatialIndex(walls,bounds,24);
const radius=10;
function candidate(f,local){
 const sin=Math.sin(f.yaw),cos=Math.cos(f.yaw);
 let best;
 for(const {road:r,ring} of local){
  if(!r||r.cycle||r.bridge||r.tunnel||Number(r.layer??0)!==0||
     ['private','no'].includes(r.access??r.tags?.access)||['steps','motorway','trunk','track','cycleway'].includes(r.highway)||
     ['dirt','grass','earth','unpaved','gravel'].includes(r.surface??r.tags?.surface))continue;
  // Only a long edge counts. Ends of crossing streets are not footways.
  for(const i of [0,2]){
   const [ax,az]=ring[i],dx=ring[i+1][0]-ax,dz=ring[i+1][1]-az;
   const den=sin*dz-cos*dx;
   if(den<Math.hypot(dx,dz)*.79||den<.05)continue;
   const d=((ax-f.x)*dz-(az-f.z)*dx)/den;
   const t=((ax-f.x)*cos-(az-f.z)*sin)/den;
   if(t<0||t>1||d<.28||d>radius-1)continue;
   const frame=pavementFrame(r),high=frame?.profile===1&&(i===0?frame.right:frame.left);
   // A separate path beside a building is subtracted below. Prefer the
   // through street over this path to catch the strip beyond it as well.
   const score=d+(r.walk?10:0);
   if(!best||score<best.score)best={score,d,slope:(cos*dz+sin*dx)/den,high};
  }
 }
 return best;
}

// On coincident faces, feeding raw trigonometric results into a sweep can
// leave near-duplicates on opposite sides of a segment. Use a common mm grid.
const snap=ring=>ring.map(([x,z])=>[Math.round(x*1000),Math.round(z*1000)]);
const metres=ring=>ring.map(([x,z])=>[x/1000,z/1000]);
function apron(f){
 const {x,z,yaw,width}=f,s=Math.sin(yaw),c=Math.cos(yaw);
 const local=nearby(x,z,14).filter(({box:[a,b,h,k]})=>x+14>a&&z+14>b&&x-14<h&&z-14<k);
 const target=candidate(f,local);
 if(!target)return;
 const {d,slope,high}=target;
 const world=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
 const at=u=>d-u*slope;
 function extent(sign){
  let half=Infinity;
  for(const other of shops(x,z,14)){
   if(other.buildingId!==f.buildingId||Math.cos(yaw-other.yaw)<.998)continue;
   const dx=other.x-x,dz=other.z-z,offset=sign*(c*dx-s*dz);
   if(offset>.1&&Math.abs(s*dx+c*dz)<.18&&offset<(width+other.width)/2+4)
    half=Math.min(half,(offset+(width-other.width)/2)/2);
  }
  return sign*(Number.isFinite(half)?Math.min(half,width/2+2.1):width/2+.55);
 }
 const a=extent(-1),b=extent(1);
 if(Math.min(at(a),at(b))<.06||Math.max(at(a),at(b))>11)return;
 const outline=[world(a,-.16),world(b,-.16),world(b,at(b)),world(a,at(a))];
 if(boundaries(x,z,15).some(([a,b])=>inside(...a,outline)||inside(...b,outline)||
    outline.some((v,j)=>intersects(a,b,v,outline[(j+1)%4]))))return;
 const [x0,z0,x1,z1]=bounds(outline);
 const masks=local.filter(o=>o.box[2]>x0&&o.box[0]<x1&&o.box[3]>z0&&o.box[1]<z1).map(o=>o.mask);
 // Keep tree wells aligned with each shop rather than compass north.
 for(const t of trees(x,z,15)){
  if(t.x<x0-1||t.z<z0-1||t.x>x1+1||t.z>z1+1)continue;
  const u=(t.x-x)*c-(t.z-z)*s,v=(t.x-x)*s+(t.z-z)*c,r=.54;
  masks.push([[world(u-r,v-r),world(u+r,v-r),world(u+r,v+r),world(u-r,v+r)]]);
 }
 for(const p of occupied(x,z))masks.push(p);
 const polygons=clipping.difference([snap(outline)],...masks.map(p=>p.map(snap))).map(p=>p.map(metres));
 const result=[];
 for(const poly of polygons){
  // Discard slivers and islands. Require an actual joint to the chosen
  // public paving, and a clear path from this joint back towards the door.
  const coords=poly[0].map(([h,k])=>[(h-x)*c-(k-z)*s,(h-x)*s+(k-z)*c]);
  const ends=coords.filter(([u,v])=>Math.abs(v-at(u))<.002).map(p=>p[0]);
  if(Math.max(...ends)-Math.min(...ends)<.7)continue;
  const mid=(Math.max(...ends)+Math.min(...ends))/2;
  const end=world(mid,at(mid)-.04);
  if(!inside(...end,poly[0],poly.slice(1)))continue;
  if(local.some(({road,mask})=>!road&&mask[0]!==host.get(f.buildingId).p&&
    mask[0].some((p,i,ring)=>intersects(world(mid,.03),end,p,ring[(i+1)%ring.length]))))continue;
  const points=[],holes=[];
  for(const ring of poly){
   if(points.length)holes.push(points.length/2);
   for(const [h,k] of ring.slice(0,-1))points.push(Math.round((h-x)*1000),Math.round((k-z)*1000));
  }
  const indices=Earcut.triangulate(points,holes);
  let area=0;
  for(let i=0;i<indices.length;i+=3){
   const h=indices[i]*2,k=indices[i+1]*2,l=indices[i+2]*2;
   area+=(points[k]-points[h])*(points[l+1]-points[h+1])-(points[l]-points[h])*(points[k+1]-points[h+1]);
  }
  if(area<1.6e6||points.length>64)continue;
  reserve(poly,x,z);
  result.push([points,holes,indices]);
 }
 if(result.length)return [+x.toFixed(3),+z.toFixed(3),+yaw.toFixed(4),+d.toFixed(3),+slope.toFixed(4),high?1:0,result];
}
function intersects(a,b,c,d){
 const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;
}
const used=new Map();
function occupied(x,z){
 const patches=[];
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
  patches.push(...(used.get((Math.floor(x/32)+i)+':'+(Math.floor(z/32)+j))??[]));
 return patches;
}
function reserve(p,x,z){
 const key=Math.floor(x/32)+':'+Math.floor(z/32);
 if(!used.has(key))used.set(key,[]);
 used.get(key).push(p);
}
const rows=valid.map(apron).filter(Boolean);
const data='// © OpenStreetMap contributors, ODbL 1.0. Inferred joints, not surveyed pavement.\n'+
 '// Generated by webapp/scripts/tirana/compileShopPaving.mjs. Offsets are millimetres.\n'+
 'export const SHOP_PAVING=[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n';
writeFileSync(new URL('../../src/games/tirana-street-life/shopPavingData.mjs',import.meta.url),data);
console.log(valid.length,'eligible entrances,',rows.length,'connections,',data.length,'bytes');
