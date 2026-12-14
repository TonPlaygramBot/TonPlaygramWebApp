// Offline only. These are local scenery envelopes around the game's houses.
// They are not property surveys. A failed clearance test leaves the span open.
import {bounds,hash,inside,nearestPoint,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {wallSegmentDistance} from '../../src/games/tirana-environment/perimeterWallCore.mjs';
import {envelope,yardCandidate} from '../../src/games/tirana-environment/yardPlan.mjs';

const cm=x=>Math.round(x*100)/100;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const left=([x,z])=>[-z,x];
const lerp=(a,b,t)=>[cm(a[0]+(b[0]-a[0])*t),cm(a[1]+(b[1]-a[1])*t)];
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
const expand=([x,z,u,v],r)=>[x-r,z-r,u+r,v+r];
const separate=([x,z,u,v],[l,t,r,b])=>x>r||u<l||z>b||v<t;
const line=(a,b,pad,extra)=>({a,b,pad,box:expand(bounds([a,b]),pad),...extra});
const polygon=(ring,pad,extra)=>({ring,pad,box:expand(bounds(ring),pad),...extra});
const corner=(f,x,z)=>f.center.map((c,i)=>cm(c+x*f.u[i]+z*f.v[i]));
const streets=new Set(['residential','living_street']);
const lanes=new Set([...streets,'service','unclassified','tertiary','secondary','pedestrian','footway','path']);

function candidate(b,context) {
  const {excludedIds,tagged,generic}=context, id=String(b.id);
  if(excludedIds.has(id)||!b.p||b.p.length<3)return;
  const source=tagged.get(id);
  if(source?.house){
    // Real house tags can refer to narrow, stepped or attached houses that
    // are too small for the main garden/roof kit. No roof is inferred here.
    const frame=envelope(b.p);
    if(!frame||b.h<2||Math.min(frame.w,frame.h)<3)return;
    const sidesOnly=b.h>16||b.h<2.5||Math.max(frame.w,frame.h)>32;
    return {...frame,seed:hash(id),building:b,generic:false,specific:true,sidesOnly};
  }
  if(!source&&!generic.has(id)&&b.tags?.building!=='yes')return;
  const shell=b.tags?.building?b:{...b,tags:{...b.tags,building:source?.kind||'yes'}};
  const home=yardCandidate(shell,excludedIds);
  // The spatial index contains the live object. A temporary copy with
  // restored tags must not obstruct its own gate or interior check.
  if(home)home.building=b;
  return home;
}

// Use the house axes, not a screen-aligned square. Score a road against
// each face and retain the alternatives when the closest entry is blocked.
function faces(home,roads) {
  const {u,v,w,h,center,generic}=home;
  const frontage=[];
  const local=roads.some(r=>streets.has(r.highway)&&len(center,nearestPoint(center,r.a,r.b))<47);
  if(generic&&!local)return frontage;
  for(const [i,axis] of [u,v,left(v),left(left(v))].entries()){
    const f={center,u:axis,v:left(axis),w:i%2?h:w,h:i%2?w:h};
    const mid=corner(f,0,-f.h/2);
    let best;
    for(const road of roads){
      if(road.tunnel||road.bridge||road.cycle||road.access==='no'||road.access==='private'||
         !lanes.has(road.highway))continue;
      const foot=nearestPoint(mid,road.a,road.b);
      const d=len(foot,mid),align=dot(sub(mid,foot),f.v)/d;
      if(!(align>.53&&d-road.w/2<43))continue;
      const score=d-road.w/2+10*(1-align)+(road.walk?5:streets.has(road.highway)?0:2);
      if(!best||score<best.score)best={...f,road,score};
    }
    if(best)frontage.push(best);
  }
  return frontage.sort((a,b)=>a.score-b.score);
}

function overlaps(block,a,b,pad){
  const {ring}=block;
  if(!ring)return wallSegmentDistance(a,b,block.a,block.b)<pad;
  return inside(...a,ring)||ring.some((q,i)=>wallSegmentDistance(a,b,q,ring[(i+1)%ring.length])<pad);
}

function siteTests(blocks,clear,home) {
  // Approaches can reach a road across the next cell. The expensive side
  // clipping pass, however, only needs obstacles inside the largest loop.
  const [x,z]=home.center, r=Math.hypot(home.w/2,home.h/2)+4;
  const extent=[x-r,z-r,x+r,z+r];
  const close=blocks.filter(block=>!separate(extent,block.box));
  const safe=(a,b,entry=false,local=close)=>{
    const pad=entry ? .74 : 0;
    const extent=[Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad];
    for(const block of entry?blocks:local){
      if(separate(extent,block.box)||(entry&&(block.road||block.corridor)))continue;
      if(overlaps(block,a,b,block.pad+(entry ? .74 : 0)))return false;
    }
    return true;
  };
  return {
    span(a,b){return safe(a,b)&&clear(a,b);},
    sample(a,b){
      const box=expand(bounds([a,b]),.01);
      const local=close.filter(s=>!separate(s.box,box));
      return (u,v)=>safe(u,v,false,local);
    },
    interior(p){
      const box=bounds(p);
      return !close.some(s=>!s.fixture&&!separate(s.box,box)&&inside(...(s.ring?s.ring[0]:s.a),p));
    },
    access(f,a,b){
      const gate=lerp(a,b,.5), end=nearestPoint(gate,f.road.a,f.road.b);
      if(dot(f.v,sub(gate,end))<.55*len(gate,end)||!safe(gate,end,true))return;
      const approach=corner(f,0,-f.h/2);
      if(!safe(approach,gate,true))return;
      return [approach,end];
    }
  };
}

// The stock front-only kit ends just inside the sides of the house. Short
// diagonal shoulders meet its two end posts, then follow the building axes.
function loop(f,old,front,side,rear){
  const x=f.w/2+side, back=f.h/2+rear;
  const a=old?.p[0]??corner(f,-x,-f.h/2-front);
  const b=old?.p[1]??corner(f,x,-f.h/2-front);
  const p=[a,b];
  if(old)p.push(corner(f,x,-f.h/2-.48));
  p.push(corner(f,x,back),corner(f,-x,back));
  if(old)p.push(corner(f,-x,-f.h/2-.48));
  return p;
}
function gateWidth(a,b,walk){
  const gap=cm(Math.min(walk?1.72:3.14,len(a,b)-2.18));
  return gap>=1.42?gap:0;
}

// Retain a safe section of a side when a utility pole or an oblique lane
// clips the rest. Check the final continuous beam again after cm rounding.
function clipSide(a,b,site) {
  const distance=len(a,b);
  if(distance<1.7)return [];
  if(site.span(a,b))return [[a,b]];
  const n=Math.ceil(distance/.58),out=[],sample=site.sample(a,b);
  let start;
  for(let i=0;i<=n;i++){
    if(i<n&&sample(lerp(a,b,i/n),lerp(a,b,(i+1)/n))){
      start??=i;
      continue;
    }
    if(start===undefined)continue;
    const u=lerp(a,b,start/n),v=lerp(a,b,i/n);
    if(len(u,v)>=2.1&&site.span(u,v))out.push([u,v]);
    start=undefined;
  }
  return out;
}

// When an isolated house has no public lane or its envelope is oversized,
// use short, parallel sections of its actual external faces. Leave the
// whole road-facing side open. No fictional link to a distant lane.
function sideSections(home,roads,site){
  const p=home.building.p,lines=edges(p);
  const winding=Math.sign(lines.reduce((sum,[a,b])=>sum+a[0]*b[1]-a[1]*b[0],0));
  if(!winding)return;
  let closest=Infinity,front;
  for(const r of roads){
    if(r.bridge||r.tunnel)continue;
    const q=nearestPoint(home.center,r.a,r.b);
    const d=len(q,home.center);
    if(d<closest&&d>.1){front=sub(q,home.center).map(c=>c/d);closest=d;}
  }
  if(!front)return;
  const runs=[];
  for(const [a,b] of lines.sort(([a,b],[c,d])=>len(c,d)-len(a,b))){
    const length=len(a,b);
    if(length<3.5)continue;
    const axis=sub(b,a).map(c=>c*winding/length);
    const out=[axis[1],-axis[0]];
    if(dot(front,out)>.24)continue;
    const mid=lerp(a,b,.5),half=Math.min(9,length*.5-.35);
    for(const depth of [1.32,.78,.5]){
      const point=t=>mid.map((c,i)=>cm(c+out[i]*depth+axis[i]*t));
      const panels=clipSide(point(-half),point(half),site);
      if(!panels.length)continue;
      for(const [u,v] of panels){
        if(runs.some(([a,b])=>wallSegmentDistance(u,v,a,b)<.55))continue;
        runs.push([u,v]);
        if(runs.length===4)return {runs,gap:0};
      }
      break;
    }
  }
  if(runs.length)return {runs,gap:0};
}

const profiles=[[2.65,1.58,1.95],[1.77,1.14,1.3],[1.2,.78,.94],[.88,.59,.66],[.72,.48,.49]];
function planHome(fronts,old,site) {
  // Prefer a single enclosure with a real open approach. Width, depth and
  // access are evaluated together, including the ground inside the ring.
  for(const f of fronts){
    for(const [front,side,rear] of profiles){
      const p=loop(f,old,front,side,rear);
      const [a,b]=p;
      const gap=old?0:gateWidth(a,b,f.road.walk);
      if(!old&&!gap)continue;
      const runs=edges(p).slice(old?1:0);
      if(runs.some(([u,v])=>len(u,v)<(old?1.05:1.7)||!site.span(u,v))||!site.interior(p))continue;
      const access=old?old.access:site.access(f,a,b);
      if(access)return {runs,gap,access,loop:p,street:f.road?.name||old?.street};
    }
  }
  // Dense terraces often have a shared alley. Keep it open and use a
  // smaller central gate, or only the safe side and rear sections.
  let best;
  for(const f of fronts.slice(0,2)){
    for(const [front,side,rear] of profiles.slice(1)){
      const p=loop(f,old,front,side,rear);
      const sides=edges(p).slice(1);
      let entry,access,gap=0;
      if(!old){
        for(const half of [f.w/2+side, f.w/2-.24, Math.min(2.78,f.w/2)]){
          const a=corner(f,-half,-f.h/2-front),b=corner(f,half,-f.h/2-front);
          const width=gateWidth(a,b,f.road.walk);
          if(!width||!site.span(a,b))continue;
          access=site.access(f,a,b);
          if(access){entry=[a,b];gap=width;break;}
        }
      }
      // A second face must never fence off the original street frontage.
      if(!entry&&!old&&f!==fronts[0])continue;
      const runs=entry?[entry]:[];
      for(const [a,b] of sides)runs.push(...clipSide(a,b,site));
      // Clipping can leave every edge untouched even though a protected
      // object is inside. Do not accidentally enclose it on the fallback.
      if((old||entry)&&runs.length===p.length-Number(!!old)&&
          runs.every(([,b],i)=>len(b,runs[i+1]?.[0]??p[0])===0))continue;
      const metres=runs.reduce((sum,[a,b])=>sum+len(a,b),0);
      if(!runs.length||(!entry&&metres<3))continue;
      const score=metres+(entry?100:0)-runs.length*.2;
      if(!best||score>best.score)best={runs,score,gap,access,street:old?.street||f.road?.name};
    }
    if(best?.gap)break;
  }
  return best;
}

export function planInfill(world,context){
  const {plots,clear,segments,areas,fixtures,paving}=context;
  const existing=new Map(plots.map(p=>[p.seed,p]));
  const counts=new Map();
  for(const b of world.buildings){
    const seed=hash(b.id);
    counts.set(seed,(counts.get(seed)||0)+1);
  }
  const roads=world.roads.filter(r=>r.w>0&&!r.tunnel);
  const nearby=spatialIndex(roads,r=>bounds([r.a,r.b]),48);
  const obstacles=[
    ...roads.map(r=>line(r.a,r.b,r.w/2+(r.walk ? .9 : 2.32),{road:true})),
    ...paving.map(p=>polygon(p,.24,{road:true})),
    ...segments.map(s=>line(s.a,s.b,s.pad)),
    ...areas.map(p=>polygon(p,.6)),
    ...fixtures.map(({a,b,pad})=>line(a,b,pad,{fixture:true})),
    ...world.buildings.filter(b=>b.p?.length>=3).map(b=>polygon(b.p,.7,{owner:b})),
  ];
  for(const {p,access,seed,gateWidth} of plots){
    obstacles.push(polygon(p,.83,{seed}));
    obstacles.push(line(...access,gateWidth/2+.3,{corridor:true,seed}));
  }
  const obstacleIndex=spatialIndex(obstacles,b=>b.box,24);
  const additions=new Map();
  const sites=[];
  const candidates=world.buildings.map(b=>candidate(b,context)).filter(Boolean)
    .sort((a,b)=>Number(!!b.specific)-Number(!!a.specific)||Number(a.generic)-Number(b.generic)||a.seed-b.seed);
  for(const [index,home] of candidates.entries()){
    if(context.report&&index%1000===0)context.report(index,candidates.length,sites.length);
    const {seed,center:[x,z],building}=home;
    const old=existing.get(seed);
    if((old&&!old.partial)||counts.get(seed)!==1)continue;
    let fronts;
    if(old){
      const delta=sub(old.p[1],old.p[0]),width=len(old.p[0],old.p[1]);
      const u=delta.map(t=>t/width);
      fronts=[{center:home.center,u,v:left(u),w:width+.2,h:Math.abs(dot(u,home.u))>.5?home.h:home.w}];
    }else fronts=faces(home,nearby(x,z,68));
    if(!fronts.length&&!home.specific)continue;
    const blocks=obstacleIndex(x,z,65).filter(b=>b.owner!==building&&b.seed!==seed);
    const gx=Math.floor(x/48),gz=Math.floor(z/48);
    for(let i=gx-3;i<=gx+3;i++)for(let j=gz-3;j<=gz+3;j++){
      const added=additions.get(i+':'+j);
      if(added)blocks.push(...added);
    }
    const site=siteTests(blocks,clear,home);
    let out=old||!home.sidesOnly?planHome(fronts,old,site):undefined;
    if(!out&&!old&&home.specific)out=sideSections(home,nearby(x,z,155),site);
    if(!out)continue;
    const key=gx+':'+gz;
    if(!additions.has(key))additions.set(key,[]);
    const used=additions.get(key);
    if(out.loop)used.push(polygon(out.loop,.78));
    else for(const [a,b] of out.runs)used.push(line(a,b,.78));
    if(out.access)used.push(line(...out.access,Math.max(1.08,out.gap/2+.14),{corridor:true}));
    const style=old?.style??[1,0,2,1,3,0][(seed>>>4)%6];
    const height=old?.height??cm((style===1?1.42:1.17)+((seed>>>9)%43)/100);
    sites.push({...out,style,height,seed,extended:!!old,generic:home.generic,specific:!!home.specific,center:[x,z]});
  }
  return {sites,candidates:candidates.length};
}
