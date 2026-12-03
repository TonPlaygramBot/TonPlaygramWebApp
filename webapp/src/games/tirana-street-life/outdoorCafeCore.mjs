const MON_CHERI_ABDYL = Object.freeze({
 color:0x582537,maxWidth:3.35,projection:.88,
 source:'Google Street View, Sep 2025, V8ux7YNqH1DNBxHgCZz6Sg'
});
/** A dated facade-mounted cover, not a license to infer tables or a permit. */
export function reviewedCafeAwning(site){
 return site?.id==='node/5723184088'&&String(site.buildingId)==='400647847'&&
   site.street==='Rruga Abdyl Frashëri'&&site.kind==='cafe'&&!site.shallowMount&&!site.visualStyle
   ? MON_CHERI_ABDYL : null;
}

const TABLE_SCALE=.56, RADIUS=1.05;
// All placement decisions are visual and local to the shared city.
export function sourceTerrace(site){
 return Boolean(site?.terrace===true&&!site.visualStyle&&!reviewedCafeAwning(site)&&site.buildingId&&
   Number.isFinite(site.yaw)&&Number.isFinite(site.width)&&site.width>=3&&
   ['cafe','restaurant','bar','pub','fast_food'].includes(site.kind));
}
export function cafeTerraceSites(stores,{clear,blocked=()=>false,avoid=()=>false}){
 const accepted=[], distance=(x,z,p)=>Math.hypot(x-p.x,z-p.z);
 for(const site of stores){
  if(!sourceTerrace(site))continue;
  const s=Math.sin(site.yaw),c=Math.cos(site.yaw),at=(u,d)=>({x:site.x+c*u+s*d,z:site.z-s*u+c*d});
  // Leave a 1.2m-wide line out of the storefront. This is a game clearance
  // check, not a claim of an official or surveyed accessibility width.
  if(![.85,1.45,2.05,2.65].every(d=>clear(at(0,d),.6)))continue;
  let best;
  for(const lateral of [1,-1]) {
   for(const depth of [2.42,2.75,3.15]){
    const p=at(lateral*Math.max(1.74,site.width*.38),depth);
    if(!clear(p,RADIUS)||blocked(p.x,p.z,RADIUS)||avoid(p.x,p.z,RADIUS)||
       accepted.some(other=>distance(p.x,p.z,other)<2.25))continue;
    best={...p,id:site.id,buildingId:site.buildingId,yaw:site.yaw,scale:TABLE_SCALE,radius:RADIUS};
    break;
   }
   if(best)break;
  }
  if(best)accepted.push(best);
 }
 return accepted;
}
