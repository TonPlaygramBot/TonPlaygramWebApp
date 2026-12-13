// Derive transverse paint only from explicitly marked walking ways. Reuse
// the road-detail spatial index rather than indexing the network again.
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const publicGround=r=>!r.bridge&&!r.tunnel&&!r.cycle&&Number(r.layer??r.tags?.layer??0)===0&&
  !['yes','building_passage'].includes(r.tags?.covered)&&
  !['private','no'].includes(r.access??r.tags?.access);
const marked=r=>r.walk&&r.tags?.footway==='crossing'&&r.way!=null&&
  (r.tags['crossing:markings']??r.tags.crossing)==='zebra'&&publicGround(r);
function ray(a,b){
  const x=b[0]-a[0],z=b[1]-a[1],length=Math.hypot(x,z);
  if(length>.05)return {x:x/length,z:z/length,length};
}
function branches(near,id,p){
  const walks=[],roads=[];
  for(const r of near(p[0],p[1])){
    const q=r.nodeA===id&&same(r.a,p)?r.b:r.nodeB===id&&same(r.b,p)?r.a:null;
    if(!q||!publicGround(r))continue;
    const v=ray(p,q);
    if(!v)continue;
    if(marked(r))walks.push({...v,road:r});
    if(!r.walk&&r.w>=4&&r.w<=16&&(r.tags?.surface??r.surface)==='asphalt')
      roads.push({...v,half:r.w/2});
  }
  // Avoid ambiguous junctions, truncated records and sharp turns.
  if(roads.length!==2||walks.length!==2)return;
  for(const [a,b] of [roads,walks])if(a.x*b.x+a.z*b.z>-.91)return;
  const [a,b]=walks;
  const dir=ray([a.x,a.z],[b.x,b.z]);
  if(!dir||roads.some(r=>Math.abs(dir.x*r.x+dir.z*r.z)>.4))return;
  return {dir,walks,roads};
}

// Each stripe must lie entirely on the two actual carriageway strips and
// inside the archived footway. Do not bridge a median, water or missing way.
const width=.44,step=.88;
function fits(x,z,roads){
  return roads.some(r=>{
    const along=x*r.x+z*r.z;
    return along>=-.055&&along<=r.length&&Math.abs(x*r.z-z*r.x)<r.half-.27;
  });
}

export function taggedCrossings(roads,near,blocked,occupied,exclude,existing){
  const seen=new Set(),output=[];
  for(const walk of roads){
    if(!marked(walk))continue;
    for(const [id,p] of [[walk.nodeA,walk.a],[walk.nodeB,walk.b]]){
      if(id==null||seen.has(id))continue;
      seen.add(id);
      const site=branches(near,id,p);
      if(!site)continue;
      const {dir,walks,roads:lanes}=site;
      const depth=Math.min(3,walks[0].road.w,walks[1].road.w);
      if(depth<1.8)continue;
      const span=Math.min(...lanes.map(r=>r.half))-.27;
      const yaw=Math.atan2(-dir.z,dir.x),pad=Math.hypot(width,depth)/2;
      const local=[];
      // Always leave a gap over the road centre. Skip a whole crossing if
      // the road mask, signal exclusion or buildings would split the run.
      const half=Math.floor((span-width/2)/step+.5);
      for(let j=-half;j<half;j++){
        const t=step*(j+.5);
        const arm=walks[t<0?0:1];
        if(Math.abs(t)+width/2>arm.length)continue;
        const x=p[0]+dir.x*t,z=p[1]+dir.z*t;
        if(blocked(x,z,pad)||occupied(x,z,pad)||exclude(x,z,pad)||
          existing.some(v=>Math.hypot(v.x-x,v.z-z)<pad+1.5)||
          output.some(v=>Math.hypot(v.x-x,v.z-z)<step-.02))break;
        const fitsBar=[-.5,0,.5].every(u=>[-.5,0,.5].every(v=>
          fits(dir.x*(t+width*u)-dir.z*depth*v,dir.z*(t+width*u)+dir.x*depth*v,lanes)));
        if(!fitsBar)continue;
        local.push({kind:'way-zebra',x,z,w:width,d:depth,yaw,evidence:'osm-way:'+arm.road.way,node:id});
      }
      if(local.length===half*2&&half>=2)output.push(...local);
    }
  }
  return output;
}
