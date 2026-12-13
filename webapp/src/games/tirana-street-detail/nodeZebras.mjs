import {NODE_ZEBRAS} from './nodeZebraData.mjs';

const at=(a,x,z)=>a[0]===x&&a[1]===z;
const ground=r=>!r.walk&&!r.cycle&&!r.tunnel&&!r.bridge&&Number(r.layer??r.tags?.layer??0)===0;
const paved=r=>ground(r)&&r.w>=4&&r.w<=13&&r.tags?.covered!=='yes'&&
  !['no','private'].includes(r.access??r.tags?.access)&&
  (r.tags?.surface??r.surface??'asphalt')==='asphalt';

// Separating axes for a complete painted run, including the approach on
// each sidewalk. Keep the crosswalk, dropped lips and shoulder gap together.
function overlap(c,x,z,dx,dz,length,half,margin){
  const u=x-c.x,v=z-c.z;
  const cos=Math.abs(dx*c.dx+dz*c.dz),sin=Math.abs(dx*c.dz-dz*c.dx);
  return Math.abs(u*c.dx+v*c.dz)<c.length+length*cos+half*sin+margin&&
    Math.abs(u*c.dz-v*c.dx)<c.half+length*sin+half*cos+margin&&
    Math.abs(u*dx+v*dz)<length+c.length*cos+c.half*sin+margin&&
    Math.abs(u*dz-v*dx)<half+c.length*sin+c.half*cos+margin;
}

export function touchesCrossing(c,p,margin=.08){
  return overlap(c,p.x,p.z,Math.cos(p.yaw),-Math.sin(p.yaw),p.w/2,p.d/2,margin);
}

// The two legacy road painters build longer quads than their endpoints.
// Test the full dash against a crossing reservation, including both caps.
export function dashAtCrossing(near,a,b,width,extension){
  const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  if(!len)return false;
  const reach=(len+extension)/2;
  for(const c of near(x,z,reach+width))
    if(overlap(c,x,z,dx/len,dz/len,reach,width/2,.08))return true;
  return false;
}

function section(r,x,z){
  const ux=r.b[0]-r.a[0],uz=r.b[1]-r.a[1],length=Math.hypot(ux,uz);
  if(!length)return;
  const start=at(r.a,x,z),sign=start?1:-1;
  return {dx:sign*ux/length,dz:sign*uz/length,length,id:start?r.nodeA:r.nodeB};
}

// Match both original arms exactly. The legacy centre retains only geometry
// and name. Extended neighbourhood arms must match the node ID as well.
export function nodeZebras(origin,near,blocked,occupied,exclude,existing,rows=NODE_ZEBRAS){
  const bars=[],zones=[],ends=new Map();
  if(!origin||!at(origin,41.3275,19.8188))return {bars,zones,ends};
  for(const [node,x,z,name,kerb] of rows){
    const close=near(x,z,10).filter(ground);
    const arms=close.filter(r=>at(r.a,x,z)||at(r.b,x,z));
    if(arms.length!==2||arms.some(r=>!paved(r)||r.name!==name)||arms[0].w!==arms[1].w)continue;
    const [a,b]=arms.map(r=>section(r,x,z));
    if(!a||!b||[a,b].some(s=>s.id!=null&&String(s.id)!==node))continue;
    const span=arms[0].w/2,depth=span<2.8?2.28:2.72;
    if(Math.min(a.length,b.length)<depth/2+.25||a.dx*b.dx+a.dz*b.dz>-.996)continue;
    const magnitude=Math.hypot(a.dx-b.dx,a.dz-b.dz);
    const dx=(b.dz-a.dz)/magnitude,dz=(a.dx-b.dx)/magnitude;
    // The existing strips have a 6 cm cap. A sharp bend would leave a
    // sliver of paint unsupported even when its four corners fit.
    if(Math.abs(a.dx*dx+a.dz*dz)*span>.055)continue;
    const zone=Object.freeze({x,z,dx,dz,length:span+.63,half:depth/2,kerb});
    if(blocked(x,z,span)||occupied(x,z,span+.2)||
      zones.some(c=>overlap(c,x,z,dx,dz,zone.length,zone.half,.25))||
      existing.some(p=>touchesCrossing(zone,p,.45)))continue;
    // A side street or parallel carriageway can own a corner of the
    // proposed return. Reject the run rather than painting over the join.
    if(close.some(r=>{
      if(arms.includes(r))return false;
      const s=section(r,x,z);
      return s&&overlap(zone,(r.a[0]+r.b[0])/2,(r.a[1]+r.b[1])/2,
        s.dx,s.dz,s.length/2,r.w/2,.18);
    }))continue;
    const yaw=Math.atan2(-dz,dx),count=Math.max(2,Math.round((span-.29)/.87));
    const pitch=(span-.26)/(count-.25),width=pitch/2,run=[];
    const pad=Math.hypot(depth,width)/2;
    for(let i=-count;i<count;i++){
      const along=pitch*(i+.5),bx=x+dx*along,bz=z+dz*along;
      if(blocked(bx,bz,pad)||occupied(bx,bz,pad)||exclude(bx,bz,pad))break;
      run.push({kind:'node-zebra',node,evidence:'osm-node:'+node,x:bx,z:bz,w:width,d:depth,yaw,reserved:zone});
    }
    if(run.length!==2*count)continue;
    bars.push(...run);zones.push(zone);
    for(const r of arms){
      const gap=ends.get(r)??[0,0];
      gap[at(r.a,x,z)?0:1]=zone.half+.36;
      ends.set(r,gap);
    }
  }
  return {bars,zones,ends};
}

// Paint-only exclusion. Work in a stripe's own axes so an oblique or
// clipped crossing shortens the adjacent paint instead of cutting an
// entire four-metre hole. The transverse half-width expands each slab.
export function trimPaint(p,zones){
  const tx=Math.sin(p.yaw),tz=Math.cos(p.yaw);
  let parts=[[-p.d/2,p.d/2]];
  for(const c of zones){
    if(!touchesCrossing(c,p))continue;
    if(p.kind==='bicycle')return [];
    let start=-Infinity,end=Infinity;
    for(const [x,z,r] of [[c.dx,c.dz,c.length],[-c.dz,c.dx,c.half]]){
      const speed=x*tx+z*tz;
      if(Math.abs(speed)<1e-8)continue;
      const centre=((c.x-p.x)*x+(c.z-p.z)*z)/speed;
      const reach=(r+.1+p.w/2*Math.abs(x*tz-z*tx))/Math.abs(speed);
      start=Math.max(start,centre-reach);
      end=Math.min(end,centre+reach);
    }
    if(end<=start)continue;
    const next=[];
    for(const [lo,hi] of parts){
      if(start>lo+.05)next.push([lo,Math.min(hi,start)]);
      if(end<hi-.05)next.push([Math.max(end,lo),hi]);
    }
    parts=next;
    if(!parts.length)return [];
  }
  return parts.map(([lo,hi])=>({...p,x:p.x+tx*(lo+hi)/2,z:p.z+tz*(lo+hi)/2,d:hi-lo}));
}

export const footprint=p=>({x:p.x,z:p.z,dx:Math.cos(p.yaw),dz:-Math.sin(p.yaw),length:p.w/2,half:p.d/2});
