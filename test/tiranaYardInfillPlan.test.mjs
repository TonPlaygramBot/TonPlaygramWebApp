import test from 'node:test';
import assert from 'node:assert/strict';
import {planInfill} from '../webapp/scripts/tirana/yardInfillPlan.mjs';
import {wallSegmentDistance} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import {hash,inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

const box=(x,z,w,h)=>[[x,z],[x+w,z],[x+w,z+h],[x,z+h]];
const home={id:'small',tags:{building:'house'},h:6.4,p:box(0,0,7,9)};
const street={a:[-100,-10],b:[100,-10],w:5,highway:'residential',name:'A'};
const plan=(buildings=[home],roads=[street],extra={})=>planInfill({buildings,roads},{
  plots:[],segments:[],areas:[],fixtures:[],paving:[],excludedIds:new Set(),
  generic:new Map(),tagged:new Map(buildings.filter(b=>b.tags.building==='house').map(b=>[b.id,{house:true}])),
  clear:()=>true,...extra
}).sites;

test('an open gate faces an accessible street and the complete loop surrounds its own footprint',()=>{
  const [site]=plan();
  assert.equal(site.runs.length,4);
  assert.ok(home.p.every(([x,z])=>inside(x,z,site.loop)));
  assert.ok(site.gap>=1.42);
  assert.ok(Math.abs(site.access[1][0]-3.5)<1e-9);
  assert.equal(site.access[1][1],-10);
  assert.deepEqual(site.runs[0],site.loop.slice(0,2));
  for(const [i,[a,b]] of site.runs.entries()){
    assert.deepEqual(b,site.runs[(i+1)%4][0]);
    if(i)assert.ok(wallSegmentDistance(a,b,...site.access)>1.6);
  }
});

test('a restricted side path and a gate obstruction leave the affected stretches open',()=>{
  const lane={a:[-1,3],b:[-1,22],w:1.6,walk:true,highway:'footway'};
  const [site]=plan([home],[street,lane]);
  assert.ok(!site.loop);
  for(const row of site.runs)assert.ok(wallSegmentDistance(...row,lane.a,lane.b)>=1.70-1e-8);
  const [blocked]=plan([home],[street],{segments:[{a:[-10,-4],b:[17,-4],pad:.8}]});
  assert.ok(!blocked.gap);
  assert.ok(!blocked.loop);
  assert.ok(!blocked.runs.some(([a,b])=>a[1]<0&&b[1]<0));
});

test('returns meet an existing street wall and keep its open gate and finish',()=>{
  const old={seed:hash(home.id),p:box(.1,-3,6.8,1.12),partial:true,access:[[3.5,-3],[3.5,-10]],height:1.39,style:3,gateWidth:3};
  const [site]=plan([home],[street],{plots:[old]});
  assert.ok(site.extended&&site.loop);
  assert.equal(site.style,3);
  assert.equal(site.height,1.39);
  assert.equal(site.gap,0);
  assert.deepEqual(site.runs[0][0],old.p[1]);
  assert.deepEqual(site.runs.at(-1)[1],old.p[0]);
  assert.deepEqual(plan([home],[street],{plots:[{...old,partial:false}]}),[]);
});

test('nothing crosses a protected area and shops and isolated generic outbuildings are excluded',()=>{
  assert.deepEqual(plan([home],[street],{areas:[box(-12,-15,40,40)]}),[]);
  assert.deepEqual(plan([home],[street],{excludedIds:new Set([home.id])}),[]);
  assert.deepEqual(plan([home],[street],{clear:()=>false}),[]);
  const generic={...home,tags:{building:'yes'}};
  assert.deepEqual(plan([generic],[{...street,highway:'service'}]),[]);
  assert.deepEqual(plan([{...home,tags:{building:'yes',shop:'yes'}}]),[]);
  assert.deepEqual(plan([{...home,tags:{building:'apartments'}}]),[]);
});

test('nearby home decisions are independent of source order and preserve access',()=>{
  const neighbour={...home,id:'two',p:box(9,0,6,9)};
  const sites=plan([home,neighbour]);
  assert.deepEqual(sites,plan([neighbour,home]));
  assert.equal(sites.length,2);
  for(const row of sites[1].runs){
    for(const other of sites[0].runs)assert.ok(wallSegmentDistance(...row,...other)>=.77);
    assert.ok(wallSegmentDistance(...row,...sites[0].access)>1);
  }
});

test('restoring a missing building tag does not block the host’s own entrance',()=>{
  const missing={...home,tags:{}};
  const [plot]=plan([missing],[street],{generic:new Map([[home.id,{kind:'yes'}]])});
  assert.equal(plot.generic,true);
  assert.ok(plot.loop&&plot.gap>0);
  assert.deepEqual(missing.tags,{});
});

test('a distant lane allows clipped side sections on a known house, never an invented driveway',()=>{
  const distant={...street,a:[-80,-102],b:[90,-102]};
  const [homeOnly]=plan([home],[distant]);
  assert.equal(homeOnly.gap,0);
  assert.ok(!homeOnly.access&&!homeOnly.loop);
  assert.ok(homeOnly.runs.length>=2);
  for(const [a,b] of homeOnly.runs)assert.ok(a[1]>0&&b[1]>0);
  assert.deepEqual(plan([{...home,tags:{building:'yes'}}],[distant]),[]);
  assert.deepEqual(plan([home],[distant],{areas:[box(-10,-5,26,25)]}),[]);
});

test('unusually large house uses short side walls and leaves the street frontage free',()=>{
  const wide={...home,p:box(-22,0,44,10)};
  const [plot]=plan([wide]);
  assert.equal(plot.gap,0);
  assert.ok(!plot.loop);
  for(const [a,b] of plot.runs){
    assert.ok(a[1]>0&&b[1]>0);
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<=18.02);
  }
});
