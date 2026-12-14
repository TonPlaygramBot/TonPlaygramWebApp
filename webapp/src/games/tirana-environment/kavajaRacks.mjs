import {roofClearance} from '../tirana-city-source/housingCore.mjs';
// Source POIs are unchanged. No retailer photo, visual catalogue or texture
// redistributes here; surveyed type/capacity describe the point, not the shape.
export const KAVAJA_RACK_SOURCE='© OpenStreetMap contributors, ODbL-1.0';
export const KAVAJA_RACK_POINTS=Object.freeze([
 [
  "10925217510",
  41.3226582,
  19.7919094,
  "wall_loops",
  "9"
 ],
 [
  "10962468207",
  41.3237205,
  19.7963193,
  "stands",
  "5"
 ],
 [
  "10962468217",
  41.3235326,
  19.7965647,
  "stands",
  "10"
 ],
 [
  "10996315863",
  41.3230548,
  19.7946749,
  "wall_loops",
  "6"
 ],
 [
  "10996315864",
  41.3229905,
  19.7944601,
  "wall_loops",
  "36"
 ],
 [
  "10998389239",
  41.322893,
  19.7940653,
  "wall_loops",
  "12"
 ],
 [
  "11516238289",
  41.3228262,
  19.793029,
  "stands",
  "14"
 ]
].map(Object.freeze));
export const KAVAJA_RACK_SHAPES=Object.freeze({
 stands:Object.freeze({spacing:.49,halfWidth:.078,halfDepth:.418,maxCount:7}),
 wall_loops:Object.freeze({spacing:.27,halfWidth:.054,halfDepth:.207,maxCount:12})
});
const round=n=>Math.round(n*100)/100;
export function rackPoint(lat,lon,origin){
 return {x:round((lon-origin[1])*111320*Math.cos(origin[0]*Math.PI/180)),z:round((origin[0]-lat)*111320)};
}
const distance=(x,z,a,b)=>{
 const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
};
/** Inclusive rectangle/segment test. Expand the body by mapped full road radius,
 * an extra kerb margin, or measured building/tree clearance without shifting the OSM anchor. */
export function rackIntersectsSegment(site,a,b,margin){
 const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
 const local=p=>[c*(p[0]-site.x)-s*(p[1]-site.z),s*(p[0]-site.x)+c*(p[1]-site.z)];
 const p=local(a),q=local(b),h=[site.halfWidth+margin,site.halfDepth+margin];
 let lo=0,hi=1;
 for(let i=0;i<2;i++){
  const v=q[i]-p[i];if(Math.abs(v)<1e-9){if(Math.abs(p[i])>h[i])return false;continue;}
  const u=(-h[i]-p[i])/v,w=(h[i]-p[i])/v;
  lo=Math.max(lo,Math.min(u,w));hi=Math.min(hi,Math.max(u,w));
  if(lo>hi)return false;
 }
 return true;
}
// Kavaja and citywide parking share one model envelope. The optional
// height is the paving surface under a newly admitted site.
export function rackFootprint([id,x,z,kind,capacity,yaw,surface]){
  const shape=KAVAJA_RACK_SHAPES[kind];
  const count=Math.min(shape.maxCount,Math.ceil(Number(capacity)/(kind==='stands'?2:1)));
  const halfWidth=shape.halfWidth+(count-1)*shape.spacing/2,halfDepth=shape.halfDepth;
  const radius=Math.hypot(halfWidth,halfDepth);
  return {id:'node/'+id,x,z,yaw,surface,kind,count,capacity:Number(capacity),spacing:shape.spacing,halfWidth,halfDepth,radius,
   source:'https://www.openstreetmap.org/node/'+id};
}
const nearBounds=(x,z,r,a,b)=>x>=Math.min(a[0],b[0])-r&&x<=Math.max(a[0],b[0])+r&&z>=Math.min(a[1],b[1])-r&&z<=Math.max(a[1],b[1])+r;
export function kavajaRackPlacements(world,trees,excluded=()=>false,points=KAVAJA_RACK_POINTS){
 const roads=world.roads.filter(r=>r.name==='Rruga e Kavajës'&&!r.walk&&!r.bridge&&!r.tunnel);
 return points.flatMap(([id,lat,lon,kind,capacity])=>{
  const {x,z}=rackPoint(lat,lon,world.origin),shape=KAVAJA_RACK_SHAPES[kind];
  if(!shape||!Number.isFinite(x+z)||!/^\d+$/.test(capacity)||Number(capacity)<1)return [];
  let nearest,d=30;
  for(const r of roads){const next=distance(x,z,r.a,r.b)-r.w/2;if(next<d){nearest=r;d=next;}}
  if(!nearest)return [];
  // Racks follow a canonical roadway tangent; the exact surveyed fixture azimuth
  // is not in OSM. Each Sheffield-style stand is visually used from both sides.
  const yaw=Math.atan2(nearest.a[1]-nearest.b[1],nearest.b[0]-nearest.a[0]);
  const site=rackFootprint([id,x,z,kind,capacity,yaw]);
  const {radius}=site;
  if(excluded(x,z,radius+.3))return [];
  if(world.roads.some(r=>{
   const m=r.w*.5+(r.walk?.27:.48);
   return !r.tunnel&&nearBounds(x,z,radius+m,r.a,r.b)&&rackIntersectsSegment(site,r.a,r.b,m);
  }))return [];
  if(world.buildings.some(b=>{
   let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
   for(const p of b.p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minZ=Math.min(minZ,p[1]);maxZ=Math.max(maxZ,p[1]);}
   const f=radius+.31;
   return x>=minX-f&&x<=maxX+f&&z>=minZ-f&&z<=maxZ+f&&
    (roofClearance(x,z,b.p)>0||b.p.some((p,i)=>rackIntersectsSegment(site,p,b.p[(i+1)%b.p.length],.31)));
  }))return [];
  if(trees.some(t=>Math.abs(t.x-x)<radius+.65&&Math.abs(t.z-z)<radius+.65&&rackIntersectsSegment(site,[t.x,t.z],[t.x,t.z],.65)))return [];
  return [site];
 });
}
