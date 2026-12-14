// Run offline only. The two game clients share a small, guarded change list.
// Retail nodes and building edges © OpenStreetMap contributors, ODbL 1.0.
import fs from 'node:fs';
import clip from 'polygon-clipping';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../../src/games/tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {STREET_LIFE} from '../../src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../../src/games/tirana-street-life/districtShops.mjs';
import {boulevardStorefronts} from '../../src/games/tirana-street-life/boulevardBusinesses.mjs';
import {reviewedPetroFrontage} from '../../src/games/tirana-street-life/reviewedPetroFrontage.mjs';
import {nineFrontages} from '../../src/games/tirana-street-life/nineFrontages.mjs';
import {bounds,inside,distance,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {facadeEdges} from '../../src/games/tirana-city-source/sourceCore.mjs';
const base=boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
const raw=[...base,...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts.map(withVerifiedNeighbourhoodStorefront)];
const all=raw.concat(nineFrontages(WORLD,raw),reviewedPetroFrontage(WORLD,base));
const key=s=>s.id.split('/').slice(-2).join('/');
if(process.argv[2]==='--ids'){
 console.log(JSON.stringify([...new Set(all.map(key))]));
 process.exit(0);
}
const source=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const matched=all.filter(s=>source[key(s)]).length;
if(matched<.97*all.length)throw Error('Incomplete retail extract. Matched '+matched+' of '+all.length+' entries.');
const hosts=new Map(WORLD.buildings.map(b=>[b.id,b]));
const neighbours=spatialIndex(WORLD.buildings,b=>bounds(b.p),16);
const roads=spatialIndex(WORLD.roads.filter(r=>!r.bridge&&!r.tunnel),r=>bounds([r.a,r.b]),20);
const stores=spatialIndex(all,s=>[s.x,s.z,s.x,s.z],16);
const area=p=>Math.abs(p.reduce((s,[x,z],i)=>s+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0))/2;
const box=s=>{
 const c=Math.cos(s.yaw),t=Math.sin(s.yaw),w=s.width*.5,d=s.shallowMount?.21:.33;
 return [[w,.05],[-w,.05],[-w,d],[w,d]].map(([u,v])=>[s.x+u*c+v*t,s.z-u*t+v*c]);
};
const overlaps=(a,b)=>clip.intersection([a],b).reduce((sum,[ring,...holes])=>
 sum+area(ring)-holes.reduce((acc,h)=>acc+area(h),0),0)>.0005;
const ground=s=>!s.facadeEntrance&&!['building-sign','fuel-sign'].includes(s.kind);
function buried(s){
 const p=box(s),[x,z,u,v]=bounds(p);
 return neighbours(s.x,s.z,s.width*.6).some(b=>{
  if(b.minH>2.8||b.minHeight>2.8)return false;
  const [l,y,r,k]=bounds(b.p);
  return x<r&&z<k&&u>l&&v>y&&overlaps(p,[b.p,...b.holes||[]]);
 });
}
const reserved=[];
function collision(s,origin){
 const p=box(s);
 return [...stores(s.x,s.z,14),...reserved].some(f=>f.id!==origin.id&&ground(f)&&
  Math.hypot(f.x-s.x,f.z-s.z)<(s.width+f.width)*.5+.75&&overlaps(p,[box(f)]));
}
function exposedWall(site,host,point,street){
 // Do not move a tenant to a neighbouring block, courtyard or arbitrary wall.
 // Only allow one eligible edge, facing its recorded street, on its own host.
 if(!point||!street||!inside(...point,host.p,host.holes)||site.visualStyle)return;
 const choices=[];
 for(const {a,b,ux,uz,nx,nz,yaw,length} of facadeEdges(host.p)){
  const margin=site.width/2+.35;
  const u=(point[0]-a[0])*ux+(point[1]-a[1])*uz;
  if(u<margin||length-u<margin)continue;
  const x=a[0]+ux*u+nx*.035,z=a[1]+uz*u+nz*.035;
  if(Math.hypot(x-point[0],z-point[1])>8)continue;
  const nearby=roads(x,z,26);
  if(!nearby.some(r=>r.name===street&&!r.walk&&distance([x+nx*12,z+nz*12],r.a,r.b)<10&&
    distance([x,z],r.a,r.b)>distance([x+nx,z+nz],r.a,r.b)+.7))continue;
  const candidate={...site,x,z,yaw};
  if(buried(candidate)||collision(candidate,site))continue;
  const approach=box(candidate).map(([i,j],k)=>[i+(k>=2?1.25:0)*nx,j+(k>=2?1.25:0)*nz]);
  if(neighbours(x,z,6).some(b=>overlaps(approach,[b.p,...b.holes||[]])))continue;
  if(nearby.some(r=>approach.some(p=>distance(p,r.a,r.b)<r.w/2+.1)))continue;
  choices.push({x,z,yaw});
 }
 if(choices.length===1)return choices[0];
}
const rows=[],counts={},bump=k=>counts[k]=(counts[k]??0)+1;
for(const s of all){
 if(!ground(s))continue;
 const [p,t,v]=source[key(s)]??[null,{},null];
 const host=hosts.get(s.buildingId);
 const patch={},reasons=[];
 const record=change=>{
  for(const reason of reasons)bump(reason);
  rows.push([s.id,s.buildingId,s.name,s.x,s.z,s.yaw,s.width,change,v,reasons]);
 };
 if(!host){bump('missing-host');continue;}
 const onHost=p&&inside(...p,host.p,host.holes);
 if(t.level&&t.level.split(';').every(token=>/^-?[1-9]\d*$/.test(token))){
  reasons.push('other-level');record(null);continue;
 }
 if(buried(s)){
  // Cut a corner before considering a different wall.
  const small={...s,width:s.width-.3};
  if(small.width>=3&&!buried(small)&&!collision(small,s)){
   patch.width=small.width;reasons.push('edge-trim');
  }else{
   const anchor=exposedWall(s,host,p,t['addr:street']);
   if(!anchor){reasons.push('buried');record(null);continue;}
   Object.assign(patch,anchor,{placementAccuracy:'Only clear wall facing the mapped street. Entrance unverified.'});
   reasons.push('exposed-wall');reserved.push({...s,...anchor});
  }
 }else if(collision(s,s)){
  const small={...s,width:s.width-.56};
  if(small.width>=3&&!collision(small,s)){
   patch.width=small.width;reasons.push('shared-corner');
  }
 }
 const address=t['addr:street'];
 if(s.id==='node/10101347147'&&!address){
  patch.street='';reasons.push('no-address');
 }else if(address&&address!==s.street&&(roads(s.x,s.z,50).some(r=>
    r.name===address&&distance([s.x,s.z],r.a,r.b)<45)||
    address==='Rruga e Barrikadave'&&s.x>145&&s.x<360&&s.z>-395&&s.z<-125)){
  patch.street=address;reasons.push('address');
 }
 if(t.name&&s.name&&s.name.toLowerCase()!==t.name.toLowerCase()){
  if(!onHost&&!(key(s)==='way/'+host.id)){
   reasons.push('tenant-moved');record(null);continue;
  }
  const kind=t.shop||t.amenity;
  if(!kind){reasons.push('unconfirmed-trade');record(null);continue;}
  patch.name=t.name;
  if(kind!==(s.shop||s.kind)){
   patch.kind=kind;
   if('shop' in s)patch.shop=t.shop||null;
   if('food' in s)patch.food=['cafe','bakery','pastry','restaurant','fast_food','bar'].includes(kind);
   if('terrace' in s)patch.terrace=t.outdoor_seating==='yes';
  }
  if(p&&s.point)patch.point=p;
  reasons.push('tenant');
 }
 if(reasons.length)record(patch);
}
console.error({all:all.length,matched,rows:rows.length,counts});
const lines=rows.map(row=>JSON.stringify(row)).join(',\n');
process.stdout.write('// Generated by reviewRetail.mjs. © OpenStreetMap contributors, ODbL 1.0.\n'+
 '// id, host, old name, x, z, yaw, width, replacement (null withholds the bay), source version, reasons\n'+
 'export const retailReview=[\n'+lines+'\n];\n');
