import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {bounds,spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../webapp/src/games/tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../webapp/src/games/tirana-street-life/districtShops.mjs';
import {boulevardStorefronts} from '../webapp/src/games/tirana-street-life/boulevardBusinesses.mjs';
import {reviewedPetroFrontage} from '../webapp/src/games/tirana-street-life/reviewedPetroFrontage.mjs';
import {nineFrontages} from '../webapp/src/games/tirana-street-life/nineFrontages.mjs';
import {retailReview} from '../webapp/src/games/tirana-street-life/retailReviewData.mjs';
import {reviewedRetailSites} from '../webapp/src/games/tirana-street-life/reviewedRetailSites.mjs';
import {shopPavingRows,shopPavingMasks} from '../webapp/src/games/tirana-street-life/barrikadaPaving.mjs';
import {BARRIKADA} from '../webapp/src/games/tirana-street-life/barrikadaData.mjs';
import {roadBendCaps,generatedPavingRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const clip=createRequire(new URL('../webapp/package.json',import.meta.url))('polygon-clipping');
const base=boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
const raw=[...base,...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts.map(withVerifiedNeighbourhoodStorefront)];
const area=p=>Math.abs(p.reduce((s,[x,z],i)=>s+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0))*.5;
const net=polys=>polys.reduce((sum,[outer,...holes])=>sum+area(outer)-holes.reduce((s,h)=>s+area(h),0),0);

test('the review only edits the matching branch and leaves the archived tenant intact',()=>{
 const rows=raw.concat(nineFrontages(WORLD,raw),reviewedPetroFrontage(WORLD,base));
 const lookup=new Map(rows.map(s=>[s.id,s]));
 const snapshot=JSON.stringify(rows);
 assert.equal(new Set(retailReview.map(r=>r[0])).size,retailReview.length);
 for(const [id,host,name,x,z,yaw,width,patch] of retailReview){
  const original=lookup.get(id);
  assert.ok(original,id);
  assert.deepEqual(reviewedRetailSites([original]),patch?[{...original,...patch}]:[],id);
  for(const change of [{buildingId:host+'-annex'},{name:name+' II'},{x:x+.25},{z:z-.5},{yaw:yaw+1},{width:width+1}]){
   const newer={...original,...change};
   assert.equal(reviewedRetailSites([newer])[0],newer,id);
  }
 }
 const active=reviewedRetailSites(rows);
 assert.deepEqual(reviewedRetailSites(active),active);
 assert.equal(JSON.stringify(rows),snapshot);
 assert.equal(active.find(s=>s.id==='commercial-frontage/node/5942100385').name,'DOT the bar');
 assert.ok(!active.some(s=>s.id==='node/10215127271'),'upper-level supermarket');
});

test('ground-floor signs clear the walls of both exported cities including inner courts',()=>{
 for(const city of [WORLD,november]){
  const near=spatialIndex(city.buildings,b=>bounds(b.p),16);
  const shops=reviewedRetailSites(raw.concat(nineFrontages(city,raw),reviewedPetroFrontage(city,base)));
  const failures=[];
  for(const f of shops){
   if(f.facadeEntrance||['building-sign','fuel-sign'].includes(f.kind))continue;
   const s=Math.sin(f.yaw),c=Math.cos(f.yaw),w=f.width/2,d=f.shallowMount?.21:.33;
   const ring=[[-w,.05],[w,.05],[w,d],[-w,d]].map(([u,v])=>[f.x+u*c+v*s,f.z-u*s+v*c]);
   const [l,t,r,b]=bounds(ring);
   for(const wall of near(f.x,f.z,w+1)){
    if(wall.minH>2.8||wall.minHeight>2.8)continue;
    const [x,y,u,v]=bounds(wall.p);
    if(l>=u||t>=v||r<=x||b<=y)continue;
    const overlap=net(clip.intersection([ring],[wall.p,...wall.holes||[]]));
    if(overlap>.0005)failures.push([f.id,wall.id,overlap]);
   }
  }
  assert.deepEqual(failures,[]);
 }
});

test('Barrikadave paving respects solid walls, previous landings and the cycle track',()=>{
 const infill=shopPavingMasks(BARRIKADA);
 assert.equal(BARRIKADA.length,2);
 assert.ok(net(infill)>1250&&net(infill)<1260);
 const near=p=>{
  const [l,t,r,b]=bounds(p);
  return l<262&&t<-156&&r>170&&b>-332;
 };
 const cuts=shopPavingMasks(shopPavingRows.filter(r=>!BARRIKADA.includes(r))).filter(p=>near(p[0]));
 for(const b of WORLD.buildings)if(near(b.p))cuts.push([b.p,...b.holes||[]]);
 const caps=roadBendCaps(WORLD.roads);
 for(const r of WORLD.roads){
  if(r.tunnel||!near([r.a,r.b]))continue;
  const p=generatedPavingRing(r,caps);
  if(p?.length>=3)cuts.push([p]);
 }
 // Match the compiler's millimetre grid at shared edges.
 const grid=p=>p.map(r=>r.map(([x,z])=>[Math.round(x*1000),Math.round(z*1000)]));
 const patches=infill.map(grid);
 for(const cut of cuts){
  const overlap=net(clip.intersection(patches,grid(cut)));
  assert.ok(overlap<10000,'overlap in mm² '+overlap+' near '+cut[0][0]);
 }
});
