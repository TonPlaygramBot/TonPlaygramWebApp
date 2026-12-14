import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SHOP_PAVING,SHOP_LANDINGS,SHOP_SHOULDERS,SHOP_PLANTERS} from '../webapp/src/games/tirana-street-life/shopPavingData.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {bounds,inside,spatialIndex,distance} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {roadBendCaps,roadRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

test('frontages cover both sides of the centre and meet the chosen pedestrian edge',()=>{
 assert.ok(SHOP_PAVING.length>1500);
 for(const [x,z] of [[342,-150],[-262,234],[-1213,414],[-347,624]]){
  assert.ok(SHOP_PAVING.some(([h,k])=>Math.hypot(h-x,k-z)<65));
 }
 let wells=0;
 for(const [x,z,yaw,d,slope,high,patches] of SHOP_PAVING){
  assert.ok([x,z,yaw,d,slope,high].every(Number.isFinite)&&d>.27&&d<=9);
  assert.ok(high===0||high===1);
  const s=Math.sin(yaw),c=Math.cos(yaw);
  for(const [p,holes,t] of patches){
   assert.ok(p.length>=6&&p.length<=64&&p.length%2===0&&t.length%3===0);
   assert.ok(t.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/2));
   assert.ok(holes.every((i,k)=>i>=(holes[k-1]??0)+3&&i<=p.length/2-3));
   wells+=holes.length;
   let along=0;
   for(let i=0;i<p.length;i+=2){
    const u=(p[i]*c-p[i+1]*s)*.001,v=(p[i]*s+p[i+1]*c)*.001;
    assert.ok(v>=-.163&&v<=d-u*slope+.005);
    if(Math.abs(v-(d-u*slope))<.005)along++;
   }
   assert.ok(along>=2);
  }
 }
 assert.ok(wells>10);
});

test('paving triangles face upward and remain outside roads, parks, water and parking',()=>{
 const caps=roadBendCaps(WORLD.roads);
 const rings=[
  ...WORLD.roads.filter(r=>!r.tunnel&&!r.walk).map(r=>roadRing(r,r.w,.06,caps)).filter(Boolean),
  ...WORLD.parks,...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))
 ].map(p=>({p}));
 rings.push(...CITY_COMPLETION.greenAreas,...CITY_COMPLETION.parking);
 const masks=spatialIndex(rings,v=>bounds(v.p),32);
 for(const [x,z,,,,,patches] of [...SHOP_PAVING,...SHOP_LANDINGS,...SHOP_SHOULDERS]){
  const near=masks(x,z,15);
  for(const [p,,tris] of patches){
   for(let i=0;i<tris.length;i+=3){
    const a=2*tris[i],b=2*tris[i+1],c=2*tris[i+2];
    assert.ok((p[b]-p[a])*(p[c+1]-p[a+1])>(p[b+1]-p[a+1])*(p[c]-p[a]));
    const h=x+(p[a]+p[b]+p[c])/3000,k=z+(p[a+1]+p[b+1]+p[c+1])/3000;
    for(const {p:ring,holes} of near){
     if(!inside(h,k,ring,holes))continue;
     // Both the emitted origin and the offsets are rounded to millimetres.
     assert.ok([ring,...(holes??[])].some(r=>r.some((v,j)=>distance([h,k],v,r[(j+1)%r.length])<.002)),[x,z].join(','));
    }
   }
  }
 }
});

test('new door landings touch the sill, retain a clear threshold and never duplicate a road joint',()=>{
 assert.equal(SHOP_PAVING.length,1806);
 assert.equal(SHOP_LANDINGS.length,898);
 const keys=new Set(SHOP_PAVING.map(([x,z])=>[x,z].join(',')));
 for(const [x,z,yaw,depth,slope,raised,patches] of SHOP_LANDINGS){
  const key=[x,z].join(',');
  assert.ok(!keys.has(key),key);
  keys.add(key);
  assert.ok(depth<=6.2&&depth>=.95&&slope===0&&raised===0);
  assert.equal(patches.length,1);
  const [p,holes,tris]=patches[0];
  assert.ok(p.length>=6&&p.length<=64&&p.length%2===0&&tris.length%3===0&&tris.length>0);
  assert.ok(tris.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/2));
  const pts=[];
  for(let i=0;i<p.length;i+=2){
   const u=(p[i]*Math.cos(yaw)-p[i+1]*Math.sin(yaw))*.001;
   const v=(p[i]*Math.sin(yaw)+p[i+1]*Math.cos(yaw))*.001;
   assert.ok(v>=-.163&&v<=depth+.005&&Number.isFinite(u),key);
   pts.push([u,v]);
  }
  const rings=[0,...holes].map((i,k)=>pts.slice(i,holes[k]));
  for(const u of [-.32,0,.32])for(const v of [.19,.48,.77])
   assert.ok(inside(u,v,rings[0],rings.slice(1)),key);
 }
});

test('terracotta pots leave the door clear and their support square remains on the assigned landing',()=>{
 assert.equal(SHOP_PLANTERS.length,330);
 const seen=new Set();
 for(const [i,[x,z,yaw,index]] of SHOP_PLANTERS.entries()){
  assert.ok(!seen.has(index));seen.add(index);
  const [fx,fz,face,,,,[[p,holes]]]=SHOP_LANDINGS[index];
  assert.equal(yaw,face);
  const c=Math.cos(face),s=Math.sin(face),dx=x-fx,dz=z-fz;
  assert.ok(Math.abs(dx*c-dz*s)>1.61);
  assert.ok(Math.abs(dx*s+dz*c-.685)<.001);
  const pts=[];
  for(let j=0;j<p.length;j+=2)pts.push([p[j]*.001,p[j+1]*.001]);
  const rings=[0,...holes].map((v,j)=>pts.slice(v,holes[j]));
  for(const u of [-.285,0,.285])for(const v of [-.285,0,.285])
   assert.ok(inside(dx+u*c+v*s,dz-u*s+v*c,rings[0],rings.slice(1)));
  assert.ok(SHOP_PLANTERS.slice(i+1).every(([a,b])=>Math.hypot(a-x,b-z)>.798));
 }
});

test('short thresholds preserve a continuous passage at the rendered door without duplicating landings',async()=>{
 const [{STREET_LIFE},{ADDITIONAL_COMMERCIAL_FRONTAGES},{ARTERIAL_FRONTAGES},{LOCAL_SHOPS},
   {NEIGHBOURHOOD},{windowPlan},{buildStreetModel}]=await Promise.all([
    import('../webapp/src/games/tirana-street-life/registry.mjs'),
    import('../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs'),
    import('../webapp/src/games/tirana-street-life/arterialFrontageData.mjs'),
    import('../webapp/src/games/tirana-street-life/districtShops.mjs'),
    import('../webapp/src/games/tirana-neighbourhood/data.mjs'),
    import('../webapp/src/games/tirana-street-life/shopWindows.mjs'),
    import('../webapp/src/games/tirana-street-life/streetModels.mjs')
 ]);
 const doors=new Map();
 for(const f of [...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts]){
  doors.set([+f.x.toFixed(3),+f.z.toFixed(3)].join(','),f);
 }
 const seen=new Set([...SHOP_PAVING,...SHOP_LANDINGS].map(([x,z])=>[x,z].join(',')));
 assert.equal(SHOP_SHOULDERS.length,75);
 let short=0;
 for(const [x,z,yaw,d,slope,high,patches] of SHOP_SHOULDERS){
  const key=[x,z].join(','),f=doors.get(key);
  assert.ok(f&&!seen.has(key),key);
  seen.add(key);
  const centre=NEIGHBOURHOOD.storefronts.includes(f)?f.width*.26:
    ARTERIAL_FRONTAGES.includes(f)||LOCAL_SHOPS.includes(f)?0:
    windowPlan(f,buildStreetModel(f,'storefront').parts).panes.at(-1).x;
  assert.ok(high===0||high===1);
  assert.equal(patches.length,1);
  const [p,holes,tris]=patches[0],points=[];
  assert.ok(tris.length>0&&tris.length%3===0&&tris.every(i=>i>=0&&i<p.length/2));
  for(let i=0;i<p.length;i+=2){
   const u=(Math.cos(yaw)*p[i]-Math.sin(yaw)*p[i+1])*.001;
   const v=(Math.sin(yaw)*p[i]+Math.cos(yaw)*p[i+1])*.001;
   assert.ok(v>=-.163&&v<=d-u*slope+.005,key);
   points.push([u,v]);
  }
  const rings=[0,...holes].map((i,k)=>points.slice(i,holes[k]));
  const joint=d-centre*slope;
  assert.ok(joint>=.149&&joint<=1.481);
  const stub=joint<=1.021&&points.filter(([u,v])=>Math.abs(v-d+u*slope)<.004).length>=2;
  if(stub)short++;
  for(const u of [centre-.32,centre,centre+.32]){
   for(const v of (stub?[.14,.5,.86].map(t=>t*(d-u*slope)):[.2,.49,.76]))
    assert.ok(inside(u,v,rings[0],rings.slice(1)),key);
  }
 }
 assert.ok(short>=66);
});
