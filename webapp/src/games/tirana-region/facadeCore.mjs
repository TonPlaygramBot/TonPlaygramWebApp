import {REVIEWED_MYSLYM_FRONTAGE_HOSTS} from '../tirana-street-life/reviewedMyslymFronts.mjs';
import {ARTERIAL_FRONTAGE_HOSTS} from '../tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_HOSTS} from '../tirana-street-life/districtShops.mjs';
/** Original, decorative facade kit. Placement uses existing footprints. */
export const AD_BRANDS=Object.freeze([
  {id:'lana',title:'KAFE LANA',line:'Kafe e mirë. Çdo ditë.',accent:'#b96537',background:'#1e332e',product:'coffee'},
  {id:'drita',title:'FURRË DRITA',line:'Bukë e ngrohtë · Çdo mëngjes',accent:'#d5a447',background:'#512f27',product:'bread'},
  {id:'lagjja',title:'MARKETI I LAGJES',line:'Të freskëta, pranë shtëpisë.',accent:'#8ca96e',background:'#233d38',product:'produce'},
  {id:'velo',title:'VELO TIRANA',line:'Lëviz lirshëm. Zbulo qytetin.',accent:'#db744c',background:'#253946',product:'bicycle'}
].map(Object.freeze));
export const stableHash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
export function distanceToSegment(p,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.z-a[1])*dz)/l)):0;return Math.hypot(p.x-a[0]-dx*t,p.z-a[1]-dz*t);}
function validPoint(p){return Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]);}
export function facadeSites(world,excluded=new Set()){
  // Only a small fraction of mapped buildings can receive the decorative kit.
  // Index those frontages rather than duplicating the city's entire road grid.
  const cells=new Map(), hosts=[];
  const cell=v=>Math.floor(v/48);
  for(const b of world.buildings||[]){
    const id=String(b.id);
    if(excluded.has(id)||ARTERIAL_FRONTAGE_HOSTS.has(id)||LOCAL_HOSTS.has(id)||REVIEWED_MYSLYM_FRONTAGE_HOSTS.has(id)||b.name?.trim())continue;
    const p=b.p,h=Number(b.h);
    if(!Number.isFinite(h)||h<6||!Array.isArray(p)||p.length<3||!p.every(validPoint))continue;
    const area=p.reduce((a,v,i)=>{const q=p[(i+1)%p.length];return a+v[0]*q[1]-q[0]*v[1];},0);
    if(Math.abs(area)<1)continue;
    const host={id,h,edges:[]};
    hosts.push(host);
    for(let i=0;i<p.length;i++){
      const a=p[i],q=p[(i+1)%p.length],dx=q[0]-a[0],dz=q[1]-a[1],length=Math.hypot(dx,dz);
      if(length<5)continue;
      const x=(a[0]+q[0])/2,z=(a[1]+q[1])/2;
      const nx=(area>0?dz:-dz)/length,nz=(area>0?-dx:dx)/length;
      let row=cells.get(cell(x));
      if(!row)cells.set(cell(x),row=new Map());
      let list=row.get(cell(z));
      if(!list)row.set(cell(z),list=[]);
      const edge={x,z,nx,nz,length,distance:Infinity};
      list.push(edge);host.edges.push(edge);
    }
  }
  if(!cells.size)return [];
  for(const r of world.roads||[]){
    const {a,b}=r;
    if(!validPoint(a)||!validPoint(b))continue;
    const minX=Math.min(a[0],b[0])-22,maxX=Math.max(a[0],b[0])+22;
    const minZ=Math.min(a[1],b[1])-22,maxZ=Math.max(a[1],b[1])+22;
    for(let x=cell(minX);x<=cell(maxX);x++){
      const row=cells.get(x);
      if(!row)continue;
      for(let z=cell(minZ);z<=cell(maxZ);z++){
        const list=row.get(z);
        if(!list)continue;
        for(const mid of list){
          if(mid.x<minX||mid.x>maxX||mid.z<minZ||mid.z>maxZ)continue;
          const d=distanceToSegment(mid,a,b);
          if(d>22||d>=mid.distance||d<=(Number(r.w)||0)/2+.3)continue;
          const out=distanceToSegment({x:mid.x+mid.nx,z:mid.z+mid.nz},a,b);
          if(out<d)mid.distance=d;
        }
      }
    }
  }
  const result=[];
  for(const host of hosts){
    const {id,h}=host;
    let best;
    for(const {x,z,nx,nz,length,distance} of host.edges){
      if(distance>22)continue;
      const candidate={id,x:x+nx*.045,z:z+nz*.045,yaw:Math.atan2(nx||0,nz||0),width:Math.min(5.5,length-.8),height:h,distance,variant:stableHash(id)%AD_BRANDS.length};
      if(!best||distance<best.distance-1e-8||Math.abs(distance-best.distance)<=1e-8&&(candidate.x<best.x||candidate.x===best.x&&candidate.z<best.z))best=candidate;
    }
    if(best)result.push(best);
  }
  return result.sort((a,b)=>a.id.localeCompare(b.id));
}
/** Grid query avoids a world-wide sort each frame; chosen slots have a hard cap. */
export function createSiteIndex(sites,cellSize=128){
  if(!Number.isFinite(cellSize)||cellSize<=0)throw Error('Invalid spatial cell size');
  const cells=new Map();
  for(const input of sites){
    if(!input||![input.x,input.z].every(Number.isFinite))throw Error('Invalid facade site coordinate');
    const site=Object.freeze({...input,id:String(input.id)}),key=`${Math.floor(site.x/cellSize)},${Math.floor(site.z/cellSize)}`;
    if(!cells.has(key))cells.set(key,[]);cells.get(key).push(site);
  }
  return (viewer,radius=240,limit=48)=>{
    if(!viewer||![viewer.x,viewer.z,radius,limit].every(Number.isFinite)||radius<0||limit<1)return [];
    const hits=[],visit=list=>{for(const s of list||[]){const d=Math.hypot(s.x-viewer.x,s.z-viewer.z);if(d<=radius)hits.push({s,d});}};
    const x0=Math.floor((viewer.x-radius)/cellSize),x1=Math.floor((viewer.x+radius)/cellSize),z0=Math.floor((viewer.z-radius)/cellSize),z1=Math.floor((viewer.z+radius)/cellSize);
    // Sparse fallback keeps huge finite radii/coordinates from scanning empty cells
    // or entering a loop whose floating-point counter can no longer advance.
    if(![x0,x1,z0,z1].every(Number.isSafeInteger)||(x1-x0+1)*(z1-z0+1)>Math.max(1,cells.size*2)){
      for(const list of cells.values())visit(list);
    }else for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)visit(cells.get(`${x},${z}`));
    return hits.sort((a,b)=>a.d-b.d||a.s.id.localeCompare(b.s.id)).slice(0,Math.min(96,Math.floor(limit))).map(h=>h.s);
  };
}
