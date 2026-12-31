import {footprintBounds} from './footprintBounds.mjs';
import {PLAYABLE_FOYERS} from '../../tirana-neighbourhood/playableFoyers.mjs';
import { BUILDING_PROFILES } from './architecture.mjs';
import { WORLD } from './world.mjs';
import { roofClearance, rooftopHelicopterSites, ROOFTOP_POOLS } from './rooftops.mjs';
import { groundHeight, buildingGround } from '../../tirana-east/terrainCore.mjs';
import { ECONOMY_BANKS, ECONOMY_PROPERTIES } from '../street-career/cityEconomyDefinitions.mjs';

// Public identities come from mapped footprints. Every interior, access route,
// equipment placement and aircraft assignment below is an authored game layout.
const PUBLIC_INTERIORS = ['175108137','256162012','361451879','236566859','356918582','460695437'];
export const SKY_TOWER_ID = '465295338';
export const CAFE_REVOLUTION_SECONDS = 3600;
const cache = new WeakMap();
const rect = (x,z,w,d) => [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]];
function centreInside(b,{minX,maxX,minZ,maxZ}) {
  let best=null, clearance=0;
  for(let x=minX+1;x<maxX;x+=1.5)
    for(let z=minZ+1;z<maxZ;z+=1.5){
      const d=roofClearance({x,z},b,clearance);if(d>clearance){best={x,z};clearance=d;}
    }
  return best && {...best,clearance};
}
function hull(points){
 const sorted=points.map(p=>[...p]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 const half=(a)=>{const out=[];for(const p of a){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};
 return [...half(sorted).slice(0,-1),...half([...sorted].reverse()).slice(0,-1)];
}
function entryFor(b,c,footprints){
 const edges=b.p.map((a,i)=>{const e=b.p[(i+1)%b.p.length],dx=e[0]-a[0],dz=e[1]-a[1],l=Math.hypot(dx,dz);return {a,e,l,x:(a[0]+e[0])/2,z:(a[1]+e[1])/2,ux:dx/l,uz:dz/l};}).filter(e=>e.l>4);
 // Keep the old distance order (including ties), then stop at the first
 // unblocked door. Only intersecting bounds need the exact courtyard test.
 for(const e of edges)e.d=Math.hypot(e.x-c.x,e.z-c.z);
 edges.sort((a,b)=>a.d-b.d);
 for(const e of edges){
  let nx=-e.uz,nz=e.ux;
  if(roofClearance({x:e.x+nx,z:e.z+nz},b)>0){nx=-nx;nz=-nz;}
  const entry={x:e.x+nx*2.8,z:e.z+nz*2.8};
  if(footprints.some(o=>o.building!==b &&
    entry.x>=o.minX && entry.x<=o.maxX && entry.z>=o.minZ && entry.z<=o.maxZ &&
    roofClearance(entry,o.building)>0))continue;
  return {...entry,nx,nz,ux:e.ux,uz:e.uz,doorX:e.x,doorZ:e.z,d:e.d};
 }
}
export function buildingAccessSites(world=WORLD) {
 if(cache.has(world))return cache.get(world);
 const economy=new Map([...ECONOMY_BANKS,...ECONOMY_PROPERTIES].map(s=>[s.buildingId,s]));
 const ids=new Set([SKY_TOWER_ID,...PUBLIC_INTERIORS,...ROOFTOP_POOLS.map(p=>p.buildingId),...rooftopHelicopterSites(world,2).map(s=>String(s.buildingId)),...economy.keys(),...PLAYABLE_FOYERS.keys()]);
 const sites=[];
 const byId=new Map();
 const footprints=world.buildings.map(building=>{
  const {minX,maxX,minZ,maxZ}=footprintBounds(building);
  const box={building,minX,maxX,minZ,maxZ};
  const id=String(building.id);
  // Preserve the first match if an authored building has multiple parts.
  if(ids.has(id)&&!byId.has(id))byId.set(id,box);
  return box;
 });
 for(const id of ids){
  const box=byId.get(id);if(!box)continue;
  const building=box.building;
  const foyer=PLAYABLE_FOYERS.get(id);
  if(foyer&&(!building.neighbourhood||building.part||building.holes?.length||building.h<3.1))continue;
  const center=centreInside(building,box);if(!center||center.clearance<3.2)continue;
  const entrance=entryFor(building,center,footprints);if(!entrance)continue;
  const ground=buildingGround(building),isCafe=id===SKY_TOWER_ID,listing=economy.get(id);
  const visualHeight=building.visualHeightSource?building.h:BUILDING_PROFILES[id]?.height??building.h;
  const roofY=ground+visualHeight-(isCafe?6:0);
  const half=Math.min(5.2,center.clearance*.66), floorRoom=rect(center.x,center.z,half*2,half*2);
  const doorPoints=[-1,1].map(s=>[entrance.x+entrance.ux*s*1.2,entrance.z+entrance.uz*s*1.2]);
  const lobby=hull([...floorRoom,...doorPoints]);
  const straight=foyer?.stairs==='straight-north'||foyer?.stairs==='straight-south';
  // Short shells get an original straight run and a narrow stairwell opening.
  // Wider lobby bounds stay as low-floor geometry, never an open full roof.
  const room=straight?rect(center.x-.42,center.z,2.8,2*(half-.69)):floorRoom;
  const stairs=straight?half>=4.6&&visualHeight>=3.15&&visualHeight<=3.45:
   (PUBLIC_INTERIORS.includes(id)||foyer?.stairs===true)&&half>=3.5&&building.h>=6;
  if(foyer?.stairs&&!stairs)continue;
  if(foyer&&Math.abs(ground-groundHeight(entrance.x,entrance.z))>.35)continue;
  const site={id:'access:'+id,buildingId:id,name:foyer?.label||listing?.name||building.name||'Tarracë publike',building,center,half,ground,roofY,
    entrance:{...entrance,y:groundHeight(entrance.x,entrance.z)+.08},lobby,room,
    kind:foyer?'public-foyer':listing?.kind|| (isCafe?'cafe':ROOFTOP_POOLS.some(p=>p.buildingId===id)?'pool':stairs?'institution':'roof'),
    economyId:listing?.id,
    stairs,travel:straight?foyer.stairs:stairs?'stairs':foyer?'lobby':'elevator',interiorY:ground+.08,
    roof:straight?{x:center.x-.42,z:center.z+(foyer.stairs==='straight-north'?-1:1)*(half+.46),y:roofY}:
     {x:center.x+(isCafe?0:-half+.8),z:center.z+half-.8,y:roofY},
    lobbyPoint:{x:center.x+half-.9,z:center.z+half-.9,y:ground+.08},
    equipment:{x:center.x+half+.85,z:center.z,y:roofY+.25},
    // Fictional room, deliberately separate from the real venue's floor plan.
    restroom:isCafe?{x:center.x-3,z:center.z-3,y:roofY}:null,
    source:isCafe?'https://skyhotel.al/':ROOFTOP_POOLS.find(p=>p.buildingId===id)?.source||'OpenStreetMap identity; authored public interior'};
  sites.push(site);
 }
 cache.set(world,sites);return sites;
}
// Never rename the map or cached access sites. Career uses the authored
// Albanian institution names for both the street sign and the tap prompt.
export function entranceLabel(site,careerDetail=false){
 const name=careerDetail && site.kind==='institution' ? BUILDING_PROFILES[site.buildingId]?.name : undefined;
 return 'HYR · '+(name||site.name);
}
export function siteVolumes(site){
 const volumes=[{p:site.lobby,minY:site.ground+.02,h:Math.min(site.roofY-.2,site.ground+3.45)}];
 if(site.stairs)volumes.push({p:site.room,minY:site.ground+.02,h:site.roofY+.1});
 return volumes;
}
export function stairTreads(site){
 if(!site.stairs)return [];
 if(site.travel==='straight-north'||site.travel==='straight-south'){
  const total=site.roofY-site.interiorY,n=Math.ceil(total/.176),run=2*(site.half-1.16);
  const sign=site.travel==='straight-north'?-1:1,x=site.center.x-.42,depth=run/n;
  const steps=Array.from({length:n},(_,i)=>({id:`${site.id}:stair:0:${i}`,x,
   z:site.center.z+sign*(-run/2+(i+.5)*depth),y:site.interiorY+total*(i+1)/n,
   w:1.82,d:depth+.025,h:.13,landing:false}));
  steps.push({id:`${site.id}:straight-top`,x,z:site.center.z+sign*(site.half-.46),
   y:site.roofY,w:2.24,d:1.50,h:.15,landing:true});
  return steps;
 }
 const total=site.roofY-site.interiorY,flights=Math.max(2,Math.ceil(total/1.6));
 const rise=total/flights,steps=9,run=3.8,depth=run/steps,result=[];
 for(let f=0;f<flights;f++){
  const sign=f%2===0?-1:1,x=site.center.x+(f%2===0?-.88:.88);
  for(let i=0;i<steps;i++){
   const y=site.interiorY+rise*(f+(i+1)/steps),z=site.center.z+sign*(-run/2+(i+.5)*depth);
   result.push({id:`${site.id}:stair:${f}:${i}`,x,z,y,w:1.65,d:depth+.025,h:.13,landing:false});
  }
  result.push({id:`${site.id}:landing:${f}`,x:site.center.x,z:site.center.z+sign*(run/2+.55),y:site.interiorY+rise*(f+1),w:3.42,d:1.15,h:.15,landing:true});
 }
 // Top exits have space to walk from either landing out onto the retained roof.
 result.push({id:`${site.id}:top`,x:site.center.x,z:site.center.z+site.half-.45,y:site.roofY,w:site.half*2,d:.95,h:.15,landing:true});
 const lastSign=(flights-1)%2===0?-1:1;
 result.push({id:`${site.id}:roof-bridge`,x:site.center.x+site.half/2,z:site.center.z+lastSign*(run/2+.55),y:site.roofY,w:site.half+.2,d:1.15,h:.15,landing:true});
 result.push({id:`${site.id}:roof-walkway`,x:site.center.x+site.half-.5,z:site.center.z,y:site.roofY,w:1.1,d:site.half*2,h:.15,landing:true});
 return result;
}
export function accessCollisionSolids(solids,sites=buildingAccessSites()){
 const byId=new Map(sites.map(s=>[s.buildingId,s]));
 const out=[];
 for(const b of solids){
  const site=byId.get(String(b.id));if(!site){out.push(b);continue;}
  const roof=site.roofY-site.ground,low=Math.min(3.45,roof-.2);
  // A shallow supported lobby; holes apply only to the local career physics.
  out.push({...b,h:.02});
  out.push({...b,minY:.02,h:low,holes:[...(b.holes||[]),site.lobby]});
  if(roof>low)out.push({...b,minY:low,h:roof,holes:[...(b.holes||[]),...(site.stairs?[site.room]:[])]});
  const add=(id,x,z,y,w,d,h)=>out.push({id,baseY:0,minY:y-h,h:y,p:rect(x,z,w,d)});
  add(site.id+':lobby-floor',site.center.x,site.center.z,site.interiorY,site.half*2,site.half*2,.08);
  for(const t of stairTreads(site))add(t.id,t.x,t.z,t.y,t.w,t.d,t.h);
  if(site.travel==='straight-north'||site.travel==='straight-south'){
   // Keep the access end open; the other three sides protect the narrow roof opening.
   const [[x0,z0],[x1],,[,z1]]=site.room,y=site.roofY+.96,back=site.travel==='straight-north'?z1:z0;
   for(const [i,x] of [x0,x1].entries())add(`${site.id}:rim:${i}`,x,(z0+z1)/2,y,.07,z1-z0,.96);
   add(`${site.id}:rim:back`,(x0+x1)/2,back,y,x1-x0,.07,.96);
  }
  if(site.kind==='cafe'){
   const r=11.25,p=Array.from({length:40},(_,i)=>[site.center.x+Math.cos(i*Math.PI/20)*r,site.center.z+Math.sin(i*Math.PI/20)*r]);
   out.push({id:site.id+':cafe-floor',baseY:0,minY:site.roofY-.3,h:site.roofY,p});
   const railingOuter=p.map(v=>[site.center.x+(v[0]-site.center.x)*1.015,site.center.z+(v[1]-site.center.z)*1.015]);
   const railingInner=p.map(v=>[site.center.x+(v[0]-site.center.x)*.975,site.center.z+(v[1]-site.center.z)*.975]);
   out.push({id:site.id+':cafe-railing',baseY:0,minY:site.roofY,h:site.roofY+.8,p:railingOuter,holes:[railingInner]});
   // Perimeter waist rail leaves the view clear. A deliberate jump can clear it.
   for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;add(`${site.id}:rail:${i}`,x,z,site.roofY+.8,.48,.48,.8);}
   const wc=site.restroom;
   add(site.id+':wc-back',wc.x,wc.z-1.4,site.roofY+2.7,3.1,.15,2.7);
   add(site.id+':wc-left',wc.x-1.5,wc.z,site.roofY+2.7,.15,2.9,2.7);
   add(site.id+':wc-right',wc.x+1.5,wc.z,site.roofY+2.7,.15,2.9,2.7);
   add(site.id+':wc-front',wc.x-1,wc.z+1.4,site.roofY+2.7,1.1,.15,2.7);
  }
 }
 return out;
}
