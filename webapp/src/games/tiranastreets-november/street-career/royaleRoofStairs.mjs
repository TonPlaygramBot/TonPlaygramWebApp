// Fictional freestanding stairs for unmarked game scenery. Never infer real doors or routes.
const STEP_LIMIT=.19, WIDTH=2.1, DEPTH=.46, MAX=8;
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const dot=(x,z,nx,nz)=>x*nx+z*nz;
const footprint=(p,ux,uz,nx,nz,w,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[p.x+ux*w*u/2+nx*d*v/2,p.z+uz*w*u/2+nz*d*v/2]);
function roadNear(road,p){
 const [ax,az]=road.a,[bx,bz]=road.b, dx=bx-ax,dz=bz-az;
 const t=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.z-az)*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(p.x-ax-t*dx,p.z-az-t*dz)<(road.w??3)/2+2;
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
 const routes=[], used=new Set();
 for(const b of world.buildings){
  if(routes.length>=MAX)break;
  if(b.name||b.special||b.landmark||b.heightBasis||b.visualHeightSource||(b.roofHeight??0)>.05||b.h<4.5||b.h>10||b.p.length>10)continue;
  const center={x:b.p.reduce((s,p)=>s+p[0],0)/b.p.length,z:b.p.reduce((s,p)=>s+p[1],0)/b.p.length};
  const bucket=Math.floor(center.x/200)+','+Math.floor(center.z/200);
  if(used.has(bucket))continue;
  const edges=b.p.map((a,i)=>[a,b.p[(i+1)%b.p.length]]).filter(([a,d])=>length(a,d)>4.2).sort(([a,b],[c,d])=>length(c,d)-length(a,b));
  for(const [v,w] of edges){
   const l=length(v,w),ux=(w[0]-v[0])/l,uz=(w[1]-v[1])/l;
   let nx=-uz,nz=ux;
   const x=(v[0]+w[0])/2,z=(v[1]+w[1])/2;
   if(inside(x+nx*.4,z+nz*.4,b.p)){nx=-nx;nz=-nz;}
   const pos=(d,u=0)=>({x:x+nx*d+ux*u,z:z+nz*d+uz*u});
   if([-.72,0,.72].some(u=>{const p=pos(-1.35,u);return !inside(p.x,p.z,b.p);}))continue;
   const roof=pos(-1.35),y=space.surface(roof.x,roof.z);
   const edge=pos(.7),base=ground(edge.x,edge.z)+.08, rise=y-base;
   if(rise<4.5||rise>10.5||!space.clearance({...roof,y},1.78,.37))continue;
   const n=Math.ceil((rise+.6)/STEP_LIMIT),start=pos(.70+n*DEPTH+.6),startY=ground(start.x,start.z)+.08;
   if(Math.abs(startY-base)>.4||(y-startY)/n>STEP_LIMIT)continue;
   const stepRise=(y-startY)/n, treads=[];
   let clear=true;
   for(let i=0;i<n;i++){
    const p=pos(.70+(n-i)*DEPTH-.24),floor=startY+stepRise*(i+1);
    if(floor<ground(p.x,p.z)||atRoad(p)||[-.65,0,.65].some(u=>{const c=pos(dot(p.x-x,p.z-z,nx,nz),u);return !space.clearance({...c,y:floor},1.78,.34);})){clear=false;break;}
    treads.push({...p,y:floor,w:WIDTH,d:DEPTH+.025,h:.22,ux,uz,nx,nz});
   }
   if(!clear||atRoad(start)||!space.clearance({...start,y:startY},1.78,.34))continue;
   const land=pos(-.33);
   treads.push({...land,y,w:WIDTH,d:2.57,h:.16,ux,uz,nx,nz});
   const id='royale-fictional-roof:'+routes.length;
   if(Math.abs(space.surface(roof.x,roof.z,y+.05)-y)>.001)continue;
   routes.push({id,start:{...start,y:startY},roof:{...roof,y},treads,solids:treads.map((e,i)=>({id:id+':'+i,baseY:0,minY:e.y-e.h,h:e.y,p:footprint(e,ux,uz,nx,nz,e.w,e.d)}))});
   used.add(bucket);break;
  }
 }
 return routes;
}
