// Fictional freestanding stairs for unmarked game scenery. Never infer real doors or routes.
import { mappedHouseRoof } from '../../tirana-east/housingCore.mjs';
import { ROYALE_ORBIT } from '../battle-royale/royaleInsertion.mjs';

const STEP_LIMIT=.19, WIDTH=2.1, MAX_LOCAL_ROUTES=48, LEGACY_ROUTES=8;
const GRID_SPACING=62;
const STAIR_RADIUS=455;
const EXTRA_ROUTES=26, EXTRA_SPACING=26, EXTRA_RADIUS=540;
const RAIL_OFFSET=.97, RAIL_H=.79, RAIL_W=.065;
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const dot=(x,z,nx,nz)=>x*nx+z*nz;
const footprint=(p,ux,uz,nx,nz,w,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[p.x+ux*w*u/2+nx*d*v/2,p.z+uz*w*u/2+nz*d*v/2]);
function roadNear(road,p){
 const [ax,az]=road.a,[bx,bz]=road.b, dx=bx-ax,dz=bz-az;
 const t=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.z-az)*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(p.x-ax-t*dx,p.z-az-t*dz)<(road.w??3)/2+2;
}
// These five source ways identify rendered houses with an explicit floor
// count and a level collision surface. The external stairs are game additions.
// Never use the single-floor fallback assigned to an unknown height.
export const TERRACE_STREETS=Object.freeze([
 {id:'548698877',levels:1,street:'Mihal Grameno'},
 {id:'548698890',levels:1,street:'Todi Shkurti'},
 {id:'534563171',levels:1,street:'Skënder Luarasi'},
 {id:'548722288',levels:2,street:'Pjetër Budi'},
 {id:'533358715',levels:2,street:'Grigor Heba'}
]);
const homeFloors=new Map(TERRACE_STREETS.map(s=>[s.id,s.levels]));
export function buildResidentialRoofStairs(world,space,{ground,inside}){
 const buildings=world.buildings.filter(b=>{
  const floors=homeFloors.get(String(b.id)),t=b.tags;
  if(!floors||b.sourceId!==String(b.id)||b.levels!==floors||t?.['building:levels']!==String(floors)||
     (t.building!=='house'&&t.building!=='detached')||b.h!==floors*3.2||b.minHeight||
     b.polygons?.length||t.amenity||t.shop||t.tourism||t.construction||t.historic||
     (b.roofShape&&b.roofShape!=='flat')||(t['roof:shape']&&t['roof:shape']!=='flat'))return false;
  return !mappedHouseRoof(b);
 });
 if(!buildings.length)return [];
 // Only the streets bounding these small plots can meet an approach.
 // Avoid constructing the Royale road index on entering Career.
 const boxes=buildings.map(b=>{
  const xs=b.p.map(p=>p[0]),zs=b.p.map(p=>p[1]);
  return [Math.min(...xs)-16,Math.max(...xs)+16,Math.min(...zs)-16,Math.max(...zs)+16];
 });
 // Reject distant streets against the combined bounds first. Compute the
 // padded extents once per road, keeping strict overlap for each actual plot.
 const minX=Math.min(...boxes.map(box=>box[0])),maxX=Math.max(...boxes.map(box=>box[1]));
 const minZ=Math.min(...boxes.map(box=>box[2])),maxZ=Math.max(...boxes.map(box=>box[3]));
 const roads=[];
 for(const road of world.roads){
  const {a,b,w}=road,d=(w??3)/2+2;
  const left=Math.min(a[0],b[0])-d,right=Math.max(a[0],b[0])+d;
  if(left>=maxX||right<=minX)continue;
  const near=Math.min(a[1],b[1])-d,far=Math.max(a[1],b[1])+d;
  if(near>=maxZ||far<=minZ)continue;
  for(const box of boxes){
   if(left<box[1]&&right>box[0]&&near<box[3]&&far>box[2]){
    roads.push(road);
    break;
   }
  }
 }
 const opts={ground,inside,homes:true,atRoad:p=>roads.some(r=>roadNear(r,p))};
 const turns=routesFor({buildings},space,{...opts,sideRun:true});
 const straight=routesFor({buildings},space,{...opts,previous:turns});
 return [...turns,...straight];
}
export function buildRoyaleRoofStairs(world,space,{ground,inside}){
 const cells=new Map();
 for(const r of world.roads){
  const x0=Math.floor((Math.min(r.a[0],r.b[0])-9)/40),x1=Math.floor((Math.max(r.a[0],r.b[0])+9)/40);
  const z0=Math.floor((Math.min(r.a[1],r.b[1])-9)/40),z1=Math.floor((Math.max(r.a[1],r.b[1])+9)/40);
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
   const key=x+','+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(r);
  }
 }
 const atRoad=p=>cells.get(Math.floor(p.x/40)+','+Math.floor(p.z/40))?.some(r=>roadNear(r,p));
 const previous=routesFor(world,space,{ground,inside,atRoad,legacy:true});
 const options={ground,inside,atRoad,legacy:false};
 const local=routesFor(world,space,{...options,previous,sideRun:true});
 const outlying=routesFor(world,space,{...options,previous:[...previous,...local]});
 const existing=[...local,...outlying,...previous];
 // Keep the original access points, then fill gaps rather than adding duplicate
 // staircases to already climbable roofs. Prefer entrances inside the flight area.
 const extraSide=routesFor(world,space,{...options,previous:existing,sideRun:true,extraLimit:18});
 const extraStraight=routesFor(world,space,{
  ...options,previous:[...existing,...extraSide],extraLimit:EXTRA_ROUTES-extraSide.length
 });
 return [...existing,...extraSide,...extraStraight];
}
function routesFor(world,space,{ground,inside,atRoad,legacy,previous=[],sideRun=false,extraLimit=0,homes=false}){
 const routes=[], used=new Set(), candidates=[];
 const tracked=new Set(previous.map(r=>r.buildingId));
 const minHeight=legacy?4.5:3.1;
 const depth=legacy?.46:.29;
 for(const b of world.buildings){
  if(b.name||b.special||b.landmark||(!homes&&b.heightBasis)||b.visualHeightSource||(!legacy&&(b.part||b.holes?.length||tracked.has(String(b.id))))||(b.roofHeight??0)>.05||b.h<minHeight||b.h>(sideRun?18:10)||b.p.length>(legacy?10:14))continue;
  const x=b.p.reduce((s,p)=>s+p[0],0)/b.p.length,z=b.p.reduce((s,p)=>s+p[1],0)/b.p.length;
  const dx=x-ROYALE_ORBIT.x,dz=z-ROYALE_ORBIT.z;
  const d=Math.hypot(dx,dz);
  if(!homes&&!legacy&&d>(extraLimit?EXTRA_RADIUS:STAIR_RADIUS))continue;
  if(extraLimit&&previous.some(r=>Math.hypot(x-r.roof.x,z-r.roof.z)<19))continue;
  const insideFlight=Math.hypot(dx/ROYALE_ORBIT.rx,dz/ROYALE_ORBIT.rz)<=.93;
  const spacing=extraLimit?EXTRA_SPACING:GRID_SPACING;
  // Cover the drop area before the outer city. The tile key avoids concentrating
  // several prefabs on adjoining structures before other districts get a route.
  candidates.push({b,d,insideFlight,bucket:legacy?Math.floor(x/200)+','+Math.floor(z/200):Math.floor(dx/spacing)+','+Math.floor(dz/spacing)});
 }
 if(!legacy)candidates.sort((a,b)=>(extraLimit?Number(b.insideFlight)-Number(a.insideFlight):0)||a.d-b.d||String(a.b.id).localeCompare(String(b.b.id),'en'));
 for(const {b,bucket} of candidates){
  if(routes.length>=(legacy?LEGACY_ROUTES:(extraLimit||MAX_LOCAL_ROUTES)))break;
  if(used.has(bucket))continue;
  const edges=b.p.map((a,i)=>[a,b.p[(i+1)%b.p.length]]).filter(([a,d])=>length(a,d)>4.2).sort(([a,b],[c,d])=>length(c,d)-length(a,b));
  if(sideRun){
   const route=sideRoute(b,edges,space,{ground,inside,atRoad,homes},[...previous,...routes]);
   if(route){used.add(bucket);routes.push(route);}
   continue;
  }
  search: for(const [v,w] of edges)for(const shift of (legacy?[0]:[0,-.18,.18,-.29,.29])){
   const l=length(v,w),ux=(w[0]-v[0])/l,uz=(w[1]-v[1])/l;
   let nx=-uz,nz=ux;
   const x=(v[0]+w[0])/2+ux*l*shift,z=(v[1]+w[1])/2+uz*l*shift;
   if(inside(x+nx*.4,z+nz*.4,b.p)){nx=-nx;nz=-nz;}
   const pos=(d,u=0)=>({x:x+nx*d+ux*u,z:z+nz*d+uz*u});
   if([-.72,0,.72].some(u=>{const p=pos(-1.35,u);return !inside(p.x,p.z,b.p);}))continue;
   const roof=pos(-1.35),y=space.surface(roof.x,roof.z);
   if(!legacy&&[-.6,.6].some(u=>{const p=pos(-1.55,u);
    return !inside(p.x,p.z,b.p)||Math.abs(space.surface(p.x,p.z)-y)>.035;
   }))continue;
   const edge=pos(legacy?.7:.6),base=ground(edge.x,edge.z)+.08, rise=y-base;
   if(rise<minHeight||rise>10.5||!space.clearance({...roof,y},1.78,.37))continue;
   const n=Math.ceil((rise+(legacy?.6:.38))/STEP_LIMIT),start=pos(.70+n*depth+.6),startY=ground(start.x,start.z)+.08;
   if(Math.abs(startY-base)>.4||(y-startY)/n>STEP_LIMIT)continue;
   const stepRise=(y-startY)/n, treads=[];
   let clear=true;
   for(let i=0;i<n;i++){
    const p=pos(.70+(n-i)*depth-(legacy?.24:depth/2)),floor=startY+stepRise*(i+1);
    if(floor<ground(p.x,p.z)||atRoad(p)||[-.65,0,.65].some(u=>{const c=pos(dot(p.x-x,p.z-z,nx,nz),u);return !space.clearance({...c,y:floor},1.78,.34);})){clear=false;break;}
    treads.push({...p,y:floor,w:WIDTH,d:depth+.025,h:.22,ux,uz,nx,nz});
   }
   if(!clear||atRoad(start)||!space.clearance({...start,y:startY},1.78,.34))continue;
   // Reject overlaps near tile boundaries even when both hosts are in different tiles.
   if(!legacy&&[...previous,...routes].some(route=>Math.hypot(start.x-route.start.x,start.z-route.start.z)<48&&
    route.treads.some(t=>treads.some(r=>Math.hypot(r.x-t.x,r.z-t.z)<2.9))))continue;
   const land=pos(-.33);
   treads.push({...land,y,w:WIDTH,d:2.57,h:.16,ux,uz,nx,nz});
   const id=(homes?'tirana-home-stair:':'royale-fictional-roof:')+b.id;
   if(Math.abs(space.surface(roof.x,roof.z,y+.05)-y)>.001)continue;
   const solids=treads.map((e,i)=>({id:id+':'+i,baseY:0,minY:e.y-e.h,h:e.y,p:footprint(e,ux,uz,nx,nz,e.w,e.d)}));
   // Local capsule barriers track both rails; ends stay open for entry/exit.
      if(!legacy)addRails(solids,id,treads);
   const route={id,buildingId:String(b.id),start:{...start,y:startY},roof:{...roof,y},treads,solids};
   if(!legacy&&!canWalkRoute(space,route))continue;
   routes.push(route);
   used.add(bucket);break search;
  }
 }
 return routes;
}

function addRails(solids,id,treads){
 for(const [i,t] of treads.entries())for(const side of [-1,1]){
  const {ux,uz,nx,nz}=t;
  const rail={x:t.x+ux*RAIL_OFFSET*side,z:t.z+uz*RAIL_OFFSET*side};
  solids.push({id:id+':rail:'+i+':'+side,baseY:0,minY:t.y-.03,h:t.y+RAIL_H,p:footprint(rail,ux,uz,nx,nz,RAIL_W,t.d)});
 }
}

function sideRoute(b,edges,space,{ground,inside,atRoad,homes},others){
 // A game-built steel stair runs alongside a blank rear/side wall, then
 // turns onto a short top platform. The entire ascent stays outside the shell.
 const depth=.28, outside=1.55, landingInset=1.55;
 for(const [a,edge] of edges){
  const l=length(a,edge);
  if(l<10)continue;
  for(const sign of [1,-1]){
   const fx=(edge[0]-a[0])*sign/l,fz=(edge[1]-a[1])*sign/l;
   const x=(a[0]+edge[0])/2,z=(a[1]+edge[1])/2;
   let nx=-fz,nz=fx;
   if(inside(x+nx*.4,z+nz*.4,b.p)){nx=-nx;nz=-nz;}
   const pos=(u,d)=>({x:x+fx*u+nx*d,z:z+fz*u+nz*d});
   for(const end of [l*.25,l*.36,l*.42,0]){
    const roof=pos(end+.4,-landingInset),y=space.surface(roof.x,roof.z);
    if(![end-.24,end+.4,end+1.02].every(u=>{
     const p=pos(u,-landingInset);
     return inside(p.x,p.z,b.p)&&Math.abs(space.surface(p.x,p.z)-y)<.035&&space.clearance({...p,y},1.78,.35);
    }))continue;
    const base=pos(end,outside),dy=y-(ground(base.x,base.z)+.08);
    if(dy<3.1||dy>18.5)continue;
    const n=Math.ceil((dy+.45)/STEP_LIMIT);
    const begin=end-n*depth-1.05;
    if(begin<-.5*l+.6)continue;
    const start=pos(begin,outside),startY=ground(start.x,start.z)+.08;
    const rise=(y-startY)/n;
    if(rise<=0||rise>STEP_LIMIT||Math.abs(n*rise-dy)>.5||atRoad(start)||!space.clearance({...start,y:startY},1.78,.4))continue;
    const treads=[];
    for(let i=0;i<n;i++){
     const u=end-.45-(n-i-.5)*depth,p=pos(u,outside),floor=startY+rise*(i+1);
     if(floor<ground(p.x,p.z)||atRoad(p)||[outside-.62,outside,outside+.62].some(d=>{
      const q=pos(u,d);return !space.clearance({...q,y:floor},1.78,.34);
     }))break;
     treads.push({...p,y:floor,w:WIDTH,d:depth+.025,h:.18,ux:nx,uz:nz,nx:fx,nz:fz});
    }
    if(treads.length!==n||[-1.33,-.7,0,.72,1.48,2.1].some(d=>[-.65,0,.65].some(u=>{
     const p=pos(end+.4+u,d);return (d>=.72&&atRoad(p))||!space.clearance({...p,y},1.78,.38);
    })))continue;
    const landing=pos(end+.4,.34),turn={...pos(end+.4,outside),y};
    treads.push({...landing,y,w:1.68,d:3.94,h:.16,ux:fx,uz:fz,nx,nz});
    if(others.some(route=>Math.hypot(start.x-route.start.x,start.z-route.start.z)<48&&
     route.treads.some(t=>treads.some(r=>Math.hypot(r.x-t.x,r.z-t.z)<2.9))))continue;
    const id=(homes?'tirana-home-stair:':'royale-fictional-roof:')+b.id;
    const solids=treads.map((t,i)=>({id:id+':'+i,baseY:0,minY:t.y-t.h,h:t.y,p:footprint(t,t.ux,t.uz,t.nx,t.nz,t.w,t.d)}));
    addRails(solids,id,treads.slice(0,-1));
    const route={id,buildingId:String(b.id),sideRun:true,start:{...start,y:startY},roof:{...roof,y},treads,solids,turn};
    if(canWalkRoute(space,route))return route;
   }
  }
 }
 return null;
}

// Use the same swept capsule that plays the match. Candidate solids are indexed
// in a small throwaway overlay: no rejected route ever touches the real world.
function canWalkRoute(space,route){
 const preview=Object.assign(Object.create(space),{cells:new Map(),solids:[]});
 for(const solid of route.solids)preview.indexSolid(solid);
 const overlayNearby=preview.nearby.bind(preview);
 preview.nearby=(x,z)=>[...space.nearby(x,z),...overlayNearby(x,z)];
 const p={...route.start};
 if(!preview.clearance(p,1.78))return false;
 const path=route.turn?[...route.treads.slice(0,-1),route.turn,route.treads.at(-1)]:route.treads;
 for(const target of [...path,route.roof]){
  preview.move(p,target.x-p.x,target.z-p.z,1.78,.28);
  if(Math.hypot(p.x-target.x,p.z-target.z)>.24||p.y<target.y-.25||p.y>target.y+.405)return false;
 }
 if(Math.abs(p.y-route.roof.y)>.033)return false;
 for(const target of [...path].reverse().concat(route.start)){
  preview.move(p,target.x-p.x,target.z-p.z,1.78,.28);
  const support=preview.surface(p.x,p.z,p.y+.03);
  if(Math.hypot(p.x-target.x,p.z-target.z)>.24||support<p.y-.64)return false;
  p.y=support;
 }
 return Math.abs(p.y-route.start.y)<.19;
}
