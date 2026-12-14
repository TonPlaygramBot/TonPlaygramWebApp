import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import {buildStreetModel} from '../../src/games/tirana-street-life/streetModels.mjs';
import {windowPlan} from '../../src/games/tirana-street-life/shopWindows.mjs';
import {OUTDOOR_ROWS} from '../../src/games/tirana-street-life/outdoorRows.mjs';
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
import {BENCHES} from '../../src/games/tirana-neighbourhood/benchSites.mjs';
import {LAMPS} from '../../src/games/tirana-environment/urbanLampRegistry.mjs';
import {bounds,inside,spatialIndex,hash} from '../../src/games/tirana-city-completion/placementCore.mjs';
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
function candidate(f,local,short=false){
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
   if(t<0||t>1||d<(short ? .15 : .28)||d>(short ? 1.02 : radius-1))continue;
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
// When the frontage cannot be joined to a road, build only a landing
// supported by the door or its existing terrace. Never extend to an assumed
// road or garden. Retain every road connection before reserving these sites.
const services=new Set(['cafe','bar','restaurant','fast_food','pub','bakery','pastry','ice_cream']);
const seating=new Map();
for(const [id,,,,x,z,yaw,fx,fz] of OUTDOOR_ROWS){
 const depth=(x-fx)*Math.sin(yaw)+(z-fz)*Math.cos(yaw);
 seating.set(id,Math.max(depth+.98,seating.get(id)??0));
}
function landingDepth(f){
 const open=services.has(f.kind);
 const minimum=open?2.25:Math.min(1.82,.7+f.width*.18);
 return Math.min(6.2,Math.max(minimum,seating.get(f.id)??(f.terrace?3.45:0)));
}
function apron(f,landing=false,inset){
 const {x,z,yaw,width}=f,s=Math.sin(yaw),c=Math.cos(yaw);
 const local=nearby(x,z,14).filter(({box:[a,b,h,k]})=>x+14>a&&z+14>b&&x-14<h&&z-14<k);
 const target=inset?.joint??(inset?{d:inset.depth,slope:0,high:false}:landing?{d:landingDepth(f),slope:0,high:false}:candidate(f,local));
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
 const a=Math.max(extent(-1),inset?.left??-Infinity),b=Math.min(extent(1),inset?.right??Infinity);
 if(b-a<.76)return;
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
  if(landing){
   // The apron must actually start at this door. Discard islands beyond
   // another path, well or garden and require room to pass through.
   const connects=(u,v)=>inside(...world(u,v),poly[0],poly.slice(1));
   const centre=inset?.centre??0;
   if(![-.34,0,.34].every(u=>[.18,.48,.78].every(v=>connects(centre+u,v))))continue;
   if(!coords.some(([,v])=>v>=.95))continue;
  }else{
   if(inset?.joint){
    // For a narrow kerb gap the entire width at the actual entrance
    // must connect, not just an adjacent sliver of the clipped strip.
    if(![-.33,0,.33].every(offset=>{
      const u=inset.centre+offset;
      return [.13,.5,.9].every(t=>inside(...world(u,t*at(u)),poly[0],poly.slice(1)));
    }))continue;
   }
   const ends=coords.filter(([u,v])=>Math.abs(v-at(u))<.002).map(p=>p[0]);
   if(Math.max(...ends)-Math.min(...ends)<.7)continue;
   const mid=(Math.max(...ends)+Math.min(...ends))/2;
   const end=world(mid,at(mid)-.04);
   if(!inside(...end,poly[0],poly.slice(1)))continue;
   if(local.some(({road,mask})=>!road&&mask[0]!==host.get(f.buildingId).p&&
     mask[0].some((p,i,ring)=>intersects(world(mid,.03),end,p,ring[(i+1)%ring.length]))))continue;
  }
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
  if(area<(inset?.joint ? 260000 : 1600000)||points.length>64)continue;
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
const rows=[],pending=[];
for(const f of valid){
 const join=apron(f);
 if(join)rows.push(join);
 else pending.push(f);
}
// Recessed pots stay against the outer window jamb. A clearance square
// must fit entirely on this shop's landing, away from doors and fixtures.
const furniture=[
 ...BENCHES.map(([,x,z,,w])=>({x,z,r:Math.hypot(w/200,.45)})),
 ...LAMPS.map(({x,z})=>({x,z,r:.34})),
 ...[...CITY_COMPLETION.fixtures,...STREET_LIFE.stops,...STREET_LIFE.advertising].map(({x,z})=>({x,z,r:1.5}))
];
const obstacles=spatialIndex(furniture,t=>[t.x-t.r,t.z-t.r,t.x+t.r,t.z+t.r],24);
const planted=[],landings=[];
function greenery(f,row){
 if(f.width<3.9||f.shallowMount||f.facadeEntrance||f.terrace||
    !(services.has(f.kind)||['pharmacy','florist','hairdresser','clothes','beauty','shoes','hotel'].includes(f.kind)))return;
 const [x,z,yaw,,,,[[points,holes]]]=row;
 const s=Math.sin(yaw),c=Math.cos(yaw),cx=(u,v)=>[c*u+s*v,c*v-s*u];
 const pts=[];
 for(let i=0;i<points.length;i+=2)pts.push([points[i]*.001,points[i+1]*.001]);
 const rings=[0,...holes].map((i,k)=>pts.slice(i,holes[k]));
 const first=hash(f.id)%2===0?1:-1;
 for(const sign of [first,-first]){
  const u=sign*(f.width*.5-.32),v=.685;
  const [dx,dz]=cx(u,v),a=dx+x,b=dz+z,r=.29;
  if(obstacles(a,b,r).some(o=>Math.hypot(o.x-a,o.z-b)<o.r+r))continue;
  if(planted.some(([px,pz])=>Math.hypot(px-a,pz-b)<.8))continue;
  const box=[[-r,-r],[r,-r],[r,r],[-r,r]].map(([h,k])=>cx(u+h,v+k));
  if(!box.every(p=>inside(...p,rings[0],rings.slice(1))))continue;
  if(rings.some(ring=>ring.some((p,i)=>inside(...p,box)||box.some((q,j)=>intersects(p,ring[(i+1)%ring.length],q,box[(j+1)%4])))))continue;
  planted.push([+a.toFixed(3),+b.toFixed(3),yaw,landings.length-1]);
  break;
 }
}
const unserved=[];
for(const f of pending){
 const row=apron(f,true);
 if(row){landings.push(row);greenery(f,row);}else unserved.push(f);
}
// The entrance of a terrace, traditional storefront or neighbourhood kit
// is often off centre. Recover only the clear shoulder of its actual door,
// after all pre-existing polygons have been reserved. The rest may already
// be covered by a path, another threshold, planted ground or a yard wall.
const axial=new Set([...ARTERIAL_FRONTAGES,...LOCAL_SHOPS]);
const kits=new Set(NEIGHBOURHOOD.storefronts);
const shoulders=[],shortApproaches=[];
for(const f of unserved){
 let centre;
 if(axial.has(f))centre=0;
 else if(kits.has(f))centre=.26*f.width;
 else {
  const plan=windowPlan(f,buildStreetModel(f,'storefront').parts);
  if(!plan||plan.panes.length<2)continue;
  centre=plan.panes.at(-1).x;
 }
 const half=f.width*.5+.16;
 shortApproaches.push({f,centre,half});
 for(const [pad,depth] of [[1.45,1.48],[.83,1.18],[.54,1.01]]){
  const left=Math.max(-half,centre-pad),right=Math.min(half,centre+pad);
  const row=apron(f,true,{left,right,depth,centre});
  if(row){
   shoulders.push(row);
   break;
  }
 }
}
// Reproject the remaining gaps from the door centre. Unlike a landing
// these pieces must meet an existing pavement on the far side.
const filled=new Set(shoulders.map(([x,z])=>x+','+z));
for(const {f,centre,half} of shortApproaches){
 if(filled.has([+f.x.toFixed(3),+f.z.toFixed(3)].join(',')))continue;
 const x=f.x+centre*Math.cos(f.yaw),z=f.z-centre*Math.sin(f.yaw);
 const hit=candidate({x,z,yaw:f.yaw},nearby(x,z,12),true);
 if(!hit)continue;
 const joint={...hit,d:hit.d+centre*hit.slope};
 for(const pad of [1.6,.78,.45]){
  const left=Math.max(-half,centre-pad),right=Math.min(half,centre+pad);
  const row=apron(f,false,{left,right,centre,joint});
  if(row){shoulders.push(row);break;}
 }
}
const data='// © OpenStreetMap contributors, ODbL 1.0. Inferred joints, not surveyed pavement.\n'+
 '// Generated by webapp/scripts/tirana/compileShopPaving.mjs. Offsets are millimetres.\n'+
 'export const SHOP_PAVING=[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n'+
 'export const SHOP_LANDINGS=[\n'+landings.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n'+
 'export const SHOP_SHOULDERS=[\n'+shoulders.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n'+
 'export const SHOP_PLANTERS=[\n'+planted.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n';
writeFileSync(new URL('../../src/games/tirana-street-life/shopPavingData.mjs',import.meta.url),data);
console.log(valid.length,'eligible entrances,',rows.length,'connections,',landings.length,'door landings,',shoulders.length,'door shoulders,',planted.length,'planters,',data.length,'bytes');
