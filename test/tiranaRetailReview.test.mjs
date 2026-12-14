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
import {storefrontOpenings,windowPlan} from '../webapp/src/games/tirana-street-life/shopWindows.mjs';
import {buildStreetModel,retailDoor} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {reviewedKavajeFrontage} from '../webapp/src/games/tirana-street-life/reviewedKavajeFrontage.mjs';
import {reviewedRetailSites} from '../webapp/src/games/tirana-street-life/reviewedRetailSites.mjs';
import {shopPavingRows,shopPavingMasks} from '../webapp/src/games/tirana-street-life/barrikadaPaving.mjs';
import {BARRIKADA} from '../webapp/src/games/tirana-street-life/barrikadaData.mjs';
import {roadBendCaps,generatedPavingRing,roadRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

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


test('checked openings retain one tenant and reject superseded or missing evidence',()=>{
 const all=reviewedRetailSites(raw);
 assert.deepEqual(all.filter(f=>f.name==='Nalu'&&f.buildingId==='1115814080').map(f=>f.id),['node/13106545966']);
 for(const id of ['node/4612319789','node/10101347156','commercial-frontage/node/11343259171']){
  assert.ok(raw.find(f=>f.id===id));
  assert.ok(!all.some(f=>f.id===id));
 }
 // A bakery and a supermarket can be different businesses of one brand.
 assert.equal(all.filter(f=>f.name==='Xhangolli'&&f.buildingId==='229658197').length,2);
 const extra=reviewedKavajeFrontage(WORLD,raw);
 assert.deepEqual(extra.map(f=>[f.id,f.name,f.buildingId]),[['node/6177290870','Elinikon','659792494']]);
 assert.deepEqual(reviewedKavajeFrontage(november,raw),extra);
 assert.deepEqual(reviewedKavajeFrontage(WORLD,extra),[]);
 assert.deepEqual(reviewedKavajeFrontage(WORLD,[{...extra[0],id:'other'}]),[]);
 assert.deepEqual(reviewedKavajeFrontage({...WORLD,roads:[]},raw),[]);
 const host=WORLD.buildings.find(b=>b.id==='659792494');
 assert.deepEqual(reviewedKavajeFrontage({...WORLD,buildings:[{...host,p:host.p.slice(1)}]},raw),[]);
});

test('repaired bays and the pastry shop leave their glass clear of asphalt and their doorways clear of masonry',()=>{
 const changed=new Set(retailReview.filter(r=>r[9].some(k=>k.startsWith('clear-'))).map(r=>r[0]));
 const sites=[...reviewedRetailSites(raw).filter(f=>changed.has(f.id)),...reviewedKavajeFrontage(WORLD,raw)];
 const arterial=new Set([...ARTERIAL_FRONTAGES,...LOCAL_SHOPS].map(s=>s.id));
 assert.ok(sites.length>=41);
 assert.ok(changed.has('node/11975211317')&&changed.has('node/6841544458'));
 for(const city of [WORLD,november]){
  const caps=roadBendCaps(city.roads);
  const near=spatialIndex(city.buildings,b=>bounds(b.p),16);
  const streets=spatialIndex(city.roads.filter(r=>!r.walk&&!r.bridge&&!r.tunnel),r=>bounds([r.a,r.b]),20);
  for(const f of sites){
   const s=Math.sin(f.yaw),c=Math.cos(f.yaw);
   const shape=(x,w,y,z)=>[[-w,y],[w,y],[w,z],[-w,z]].map(([u,v])=>[f.x+(u+x)*c+v*s,f.z-(u+x)*s+v*c]);
   const door=shape(f.model?f.width*.26:arterial.has(f.id)?0:retailDoor(f).doorX,.48,.3,1.55);
   const face=shape(0,f.width*.5,.05,f.shallowMount?.21:.33);
   for(const wall of near(f.x,f.z,7)){
    if(wall.minH>2.8||wall.minHeight>2.8)continue;
    assert.ok(net(clip.intersection([door],[wall.p,...wall.holes||[]]))<=.0005,f.id+' doorway vs '+wall.id);
   }
   for(const r of streets(f.x,f.z,14)){
    const lane=roadRing(r,r.w+.04,.1,caps);
    if(lane)assert.ok(net(clip.intersection([face],[lane]))<=.0005,f.id+' vs '+r.name);
   }
  }
 }
});


test('an obstructed entrance keeps its mapped identity above head height without a ground-floor kit',()=>{
 const existing=new Map(raw.map(s=>[s.id,s]));
 const cases=retailReview.filter(row=>row[7]?.wallPlaque);
 assert.equal(cases.filter(row=>row[9].includes('plaque-door')).length,8);
 assert.equal(cases.filter(row=>row[9].includes('plaque-asphalt')).length,51);
 const hosts=new Map(WORLD.buildings.map(b=>[b.id,b]));
 for(const [id,buildingId,,,,,,,version] of cases){
  assert.ok(version>0);
  const original=existing.get(id);
  const [site]=reviewedRetailSites([original]);
  assert.equal(site.name,original.name);
  assert.equal(site.buildingId,buildingId);
  assert.equal(site.kind,'building-sign');
  assert.deepEqual([site.x,site.z,site.yaw],[original.x,original.z,original.yaw]);
  const model=buildStreetModel(site,'storefront');
  assert.equal(model.signs.length,1);
  assert.equal(model.signs[0].text,site.name);
  assert.equal(model.parts.length,1);
  assert.equal(windowPlan(site,model.parts),undefined);
  for(const piece of [...model.signs,...model.parts]){
   assert.ok(piece.p[1]+.12-piece.s[1]/2>2.45,id);
   assert.ok(piece.p[1]+.12+piece.s[1]/2<hosts.get(buildingId).h,id);
   assert.ok(piece.s[0]<=site.width,id);
  }
  const occupied=storefrontOpenings([original]);
  assert.ok(!occupied(buildingId,site.x,site.z,Math.sin(site.yaw),Math.cos(site.yaw),1),id);
 }
});
