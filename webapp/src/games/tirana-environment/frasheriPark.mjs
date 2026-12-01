import {roofClearance} from '../tirana-city-source/housingCore.mjs';

export const FRASHERI_PARK_ID='way/465410507';
export const FRASHERI_REFERENCES=Object.freeze({
 park:'https://www.openstreetmap.org/way/465410507',
 kids:'https://www.spottedbylocals.com/tirana/lulishtja-vellezerit-frasheri/',
 basketball:'https://www.respublica.al/2020/10/13/fotorrethohet-lulishtja-te-v%C3%ABllez%C3%ABrit-frash%C3%ABri-sh%C3%ABnimi-kujdes-zon%C3%AB-e-rrezikshme'
});
// Authored small-use positions, not surveyed equipment coordinates. Bounds
// are the mapped Frashëri parcel. The test uses the same building and path graph
// as the games and keeps the existing trees and generic bench in place.
const PLAN=Object.freeze([
 Object.freeze({kind:'court',x:29,z:503.5,w:9,d:6.3,yaw:.18}),
 Object.freeze({kind:'playground',x:41.5,z:468,w:4.8,d:4.1,yaw:.18})
]);
const segment=(x,z,a,b)=>{
 const dx=b[0]-a[0],dz=b[1]-a[1];
 const t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
};
const inBox=(x,z,r,a,b)=>
 x>=Math.min(a[0],b[0])-r&&x<=Math.max(a[0],b[0])+r&&
 z>=Math.min(a[1],b[1])-r&&z<=Math.max(a[1],b[1])+r;

export function frasheriParkFeatures(parks,world,trees,excluded=()=>false){
 const park=parks.find(s=>s.id===FRASHERI_PARK_ID&&s.category==='park'&&s.ring?.length>=4);
 if(!park)return [];
 return PLAN.flatMap(p=>{
  const radius=Math.hypot(p.w,p.d)*.5+.12;
  const {x,z}=p;
  if(roofClearance(x,z,park.ring)<radius+.32||excluded(x,z,radius))return [];
  if(park.furnishingAnchor&&Math.hypot(x-park.furnishingAnchor.x,z-park.furnishingAnchor.z)<radius+1.04)return [];
  if(trees.some(q=>Math.abs(x-q.x)<radius+.8&&Math.abs(z-q.z)<radius+.8&&Math.hypot(x-q.x,z-q.z)<radius+.8))return [];
  if(world.roads.some(r=>{
   const clearance=radius+r.w*.5+.35;
   return inBox(x,z,clearance,r.a,r.b)&&segment(x,z,r.a,r.b)<clearance;
  }))return [];
  if(world.buildings.some(b=>roofClearance(x,z,b.p)>0||b.p.some((a,i)=>{
   const c=b.p[(i+1)%b.p.length],r=radius+.36;
   return inBox(x,z,r,a,c)&&segment(x,z,a,c)<r;
  })))return [];
  return [{...p,radius}];
 });
}
