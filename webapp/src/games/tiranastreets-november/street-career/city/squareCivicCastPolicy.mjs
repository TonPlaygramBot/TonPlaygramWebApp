import {VENUE_SITES} from './venueSites.mjs';
import {guestAllowed,guestVisit,peacefulCastSeed,PEACEFUL_CAST} from './venueGuestPolicy.mjs';

// Scenic, fictional public-square display. No simulation entities or gameplay
// actions. Use the existing public venue and avoid fixtures, streets and parks.
export const CIVIC_SQUARE = VENUE_SITES.find(site=>site.id==='skenderbej');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ringValid=r=>Array.isArray(r)&&r.length>=3&&r.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]));
function pointInRing(x,z,r){
 let hit=false;
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const a=r[i],b=r[j];
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }
 return hit;
}
function segmentGap(x,z,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],len=dx*dx+dz*dz;
 const t=len?Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/len)):0;
 return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}
const edgeGap=(p,r)=>Math.min(...r.map((a,i)=>segmentGap(p.x,p.z,a,r[(i+1)%r.length])));
function nearRing(r,center,pad){
 const xs=r.map(p=>p[0]),zs=r.map(p=>p[1]);
 return Math.min(...xs)<center.x+pad&&Math.max(...xs)>center.x-pad&&Math.min(...zs)<center.z+pad&&Math.max(...zs)>center.z-pad;
}

/** Assign every registered identity once to a fixed visual group. Pairs remain
 * indivisible; no layout is accepted unless all 16 anchors can be placed. */
export function squareCivicCastPlan(world,staticClear=()=>true){
 const center=world?.landmarks?.find(p=>p.id==='square')??CIVIC_SQUARE;
 if(!center||!world)return [];
 const landmark=world.landmarks?.find(p=>p.id==='square');
 const plaza=landmark&&(world.areas||[]).find(r=>ringValid(r)&&pointInRing(landmark.x,landmark.z,r));
 if(!plaza)return [];
 const polygons=[...(world.buildings||[]).map(b=>b.p),...(world.parks||[]),...(world.water||[]),...(world.waterAreas||[]).flatMap(a=>(a.polygons||[]).map(p=>p.outer))].filter(r=>ringValid(r)&&nearRing(r,center,74));
 const roads=(world.roads||[]).filter(r=>Array.isArray(r.a)&&Array.isArray(r.b)&&segmentGap(center.x,center.z,r.a,r.b)<84);
 const baseGood=p=>pointInRing(p.x,p.z,plaza)&&edgeGap(p,plaza)>1.2&&
  !polygons.some(r=>pointInRing(p.x,p.z,r)||edgeGap(p,r)<1.2)&&
  !roads.some(r=>segmentGap(p.x,p.z,r.a,r.b)<((r.w||2)*.5+1.1))&&
  !VENUE_SITES.some(v=>distance(p,v)<Math.max(v.w,v.d)*.5+1.6)&&staticClear(p);
 const memo=new Map();
 const good=p=>{const key=p.x+':'+p.z;if(!memo.has(key))memo.set(key,baseGood(p));return memo.get(key);};
 const candidates=[];
 // Deterministic, spaced positions in the existing game plaza; no road or
 // collision changes. Runtime will independently reject blocked surfaces.
 for(let z=-42;z<=42;z+=3.5)for(let x=-42;x<=42;x+=3.5){
  const p={x:center.x+x,z:center.z+z};
  if(distance(p,center)<=43)candidates.push(p);
 }
 candidates.sort((a,b)=>distance(a,center)-distance(b,center)||a.z-b.z||a.x-b.x);
 const occupied=[],groups=[];
 for(const cast of PEACEFUL_CAST){
  const seed=peacefulCastSeed(cast.id,0),assets=guestVisit(seed);
  const candidate=candidates.find(p=>{
   const anchors=assets.length===2?[{x:p.x+1.1,z:p.z},{x:p.x-1.1,z:p.z}]:[p];
   return anchors.every(a=>occupied.every(b=>distance(a,b)>2.0)&&good(a));
  });
  if(!candidate)return [];
  const anchors=assets.length===2?[{x:candidate.x+1.1,z:candidate.z},{x:candidate.x-1.1,z:candidate.z}]:[candidate];
  occupied.push(...anchors);
  groups.push({id:cast.id,seed,center:candidate,anchors});
 }
 return groups;
}
export function squareCastBudget({quality,cores,memory,saveData}){
 if(!['balanced','high'].includes(quality)||saveData||!(cores>=4)||(Number.isFinite(memory)&&memory<4))return 0;
 // Unknown browser memory must not categorically exclude capable WebViews.
 // Keep the same one-/two-actor budget on ordinary mobile hardware.
 return quality==='high'&&cores>=8&&memory>=8?4:2;
}
export function squareCastAllowed(input){
 return input.budget>0&&guestAllowed({...input,high:true});
}
export function squareCastAnchors(group,world,ground,clear){
 const result=[];
 for(const p of group.anchors){
  const base=ground(p.x,p.z);
  if(!Number.isFinite(base))return null;
  const y=world.surface(p.x,p.z,base+.35),a={...p,y};
  if(!Number.isFinite(y)||Math.abs(y-base)>.35||!world.clearance({...a,y:y+.02},1.9,.45)||!clear(a))return null;
  result.push(a);
 }
 return result;
}
/** Prefer already resident complete groups by a small margin to prevent
 * loading churn. Never split a pair or exceed the concurrent actor cap. */
export function squareCastSelection(groups,viewer,budget,resident=[]){
 if(!viewer||budget<1)return [];
 const keep=new Set(resident);
 const sorted=groups.filter(g=>distance(g.center,viewer)<24).sort((a,b)=>
  (distance(a.center,viewer)-(keep.has(a.id)?2.5:0))-(distance(b.center,viewer)-(keep.has(b.id)?2.5:0))||a.id.localeCompare(b.id));
 const output=[];let count=0;
 for(const group of sorted){
  if(count+group.anchors.length>budget)continue;
  output.push(group);count+=group.anchors.length;
 }
 return output;
}
