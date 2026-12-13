import {distance,hash,spatialIndex} from '../tirana-city-completion/placementCore.mjs';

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

export const TABLE_SCALE=.56, RADIUS=1.05;
// Colourways are game art. Never infer a brand or seating layout from a tag.
const FABRIC=[0x8f283d,0x196658,0x335373,0xba6138,0xa53b33,0xb88136];
export function cafeFabric(id){return FABRIC[hash(id)%FABRIC.length];}

// clearStreetPoint covers buildings and carriageways. Map footways separately
// so a clear storefront never puts a chair on a through path. Immutable world
// snapshots can share this broad phase between the two city renderers.
const pathIndexes=new WeakMap();
function walkIndex(roads){
 if(!pathIndexes.has(roads)){
  pathIndexes.set(roads,spatialIndex(roads.filter(r=>r.walk&&!r.bridge&&!r.tunnel),({a,b,w=2.4})=>[
   Math.min(a[0],b[0])-w/2,Math.min(a[1],b[1])-w/2,
   Math.max(a[0],b[0])+w/2,Math.max(a[1],b[1])+w/2
  ]));
 }
 return pathIndexes.get(roads);
}
// All placement decisions are visual and local to the shared city.
export function sourceTerrace(site){
 return Boolean(site?.terrace===true&&!site.visualStyle&&!reviewedCafeAwning(site)&&site.buildingId&&
   [site.x,site.z,site.yaw,site.width].every(Number.isFinite)&&site.width>=3&&
   ['cafe','restaurant','bar','pub','fast_food'].includes(site.kind));
}
export function cafeTerraceSites(stores,{clear,blocked=()=>false,avoid=()=>false,walks}){
 const accepted=[], paths=walks&&walkIndex(walks);
 for(const site of stores){
  if(!sourceTerrace(site))continue;
  const s=Math.sin(site.yaw),c=Math.cos(site.yaw),at=(u,d)=>({x:site.x+c*u+s*d,z:site.z-s*u+c*d});
  // Leave a 1.2m-wide line out of the storefront. This is a game clearance
  // check, not a claim of an official or surveyed accessibility width.
  if(![.85,1.45,2.05,2.65].every(d=>clear(at(0,d),.6)))continue;
  let best;
  for(const lateral of [1,-1]) {
   for(const depth of [2.42,2.75,3.15,1.58]){
    const p=at(lateral*Math.max(1.74,site.width*.38),depth);
    if(!clear(p,RADIUS)||blocked(p.x,p.z,RADIUS)||avoid(p.x,p.z,RADIUS)||
       paths?.(p.x,p.z,RADIUS).some(r=>distance([p.x,p.z],r.a,r.b)<RADIUS+(r.w??2.4)/2)||
       accepted.some(other=>Math.hypot(p.x-other.x,p.z-other.z)<2.25))continue;
    best={...p,id:site.id,buildingId:site.buildingId,yaw:site.yaw,scale:TABLE_SCALE,radius:RADIUS};
    break;
   }
   if(best)break;
  }
  if(best)accepted.push(best);
 }
 return accepted;
}
