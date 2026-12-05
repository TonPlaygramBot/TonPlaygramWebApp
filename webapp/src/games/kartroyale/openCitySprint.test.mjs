import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from './racingWorld.mjs';
import {buildAliDemiAstirSprint} from './aliDemiAstirSprint.mjs';
import {planOpenCitySprint,sprintRoadGraph,openSprintGates,stepOpenSprint,startOpenSprint} from './openCitySprint.mjs';
const event=buildAliDemiAstirSprint();
test('open sprint alternatives have the same source-backed start and finish, no invented edge loop',()=>{
 assert.ok(event?.source);
 assert.notDeepEqual(event.start,event.finish);
 for(const route of Object.values(event.routes)){
  assert.deepEqual(route.points[0],event.start);
  assert.deepEqual(route.points.at(-1),event.finish);
  assert.equal(new Set(route.points.map(p=>p.join(','))).size,route.points.length);
  assert.ok(route.path.every(e=>e.sourceId&&e.width>=6));
  assert.ok(route.length>=6500&&route.length<8000);
  assert.ok(route.streetNames.includes('Rruga Ali Demi')&&route.streetNames.includes('Rruga Teodor Keko'));
 }
 assert.ok(event.routes.direct.streetNames.includes('Rruga Dritan Hoxha'));
 assert.ok(event.routes.alternate.streetNames.includes('Rruga e Kavajës'));
 assert.ok(event.routes.alternate.sharedLength/event.routes.direct.length<.65);
});
test('exact source-node continuity, including the existing Brryli bridge',()=>{
 const segments=new Map(WORLD.roads.map(r=>[r.id,r]));
 for(const route of Object.values(event.routes)){
  let previous;
  for(const edge of route.path){
   const src=segments.get(edge.sourceId);
   assert.ok(src?.nodeA&&src?.nodeB);
   const forwards=edge.a.join(',')===src.a.join(',');
   assert.equal(edge.b.join(','),(forwards?src.b:src.a).join(','));
   const from=forwards?src.nodeA:src.nodeB,to=forwards?src.nodeB:src.nodeA;
   if(previous)assert.equal(from,previous);
   previous=to;
  }
  assert.ok(route.path.some(e=>segments.get(e.sourceId).bridge));
 }
});
test('eligible map lanes honour one-way, explicit restricted, walking and layered obstacles',()=>{
 const a=[1,1],b=[50,1],c=[85,35],d=[21,-85];
 const r=(a,b,t={})=>({a,b,w:6.2,highway:'secondary',...t});
 const graph=sprintRoadGraph([
  r(a,b,{oneway:true}),r(b,c,{tags:{oneway:'-1'}}),r(b,d,{motorVehicle:'private'}),
  r(a,d,{layer:1}),r(c,d,{walk:true})
 ]);
 assert.ok(graph.adj.get(a.join(',')).has(b.join(',')));
 assert.ok(!graph.adj.get(b.join(',')).has(a.join(',')));
 assert.ok(graph.adj.get(c.join(',')).has(b.join(',')));
 assert.ok(!graph.adj.get(b.join(',')).has(c.join(',')));
 assert.ok(!graph.points.has(d.join(',')));
 assert.equal(planOpenCitySprint(graph,a.join(','),c.join(',')),null);
});
test('forward ordered gates finish once on both courses; recovery, reverse, teleports and skips fail',()=>{
 for(const route of Object.values(event.routes)){
  const gates=openSprintGates(route);
  assert.ok(gates.length>30);
  const cross=(g,sign)=>({x:g.x+sign*g.dx,z:g.z+sign*g.dz});
  const initial=startOpenSprint(),g=gates[0],end=gates.at(-1);
  const step=(s,a,b,extra={})=>stepOpenSprint(s,gates,a,b,{elapsed:123.45,...extra});
  assert.strictEqual(step(initial,cross(end,-1),cross(end,1)),initial);
  assert.strictEqual(step(initial,cross(g,1),cross(g,-1)),initial);
  assert.strictEqual(step(initial,cross(g,-1),cross(g,1),{recovered:true}),initial);
  assert.strictEqual(step(initial,cross(g,-15),cross(g,1)),initial);
  const outside=sign=>({x:cross(g,sign).x-g.dz*(g.halfWidth+.1),z:cross(g,sign).z+g.dx*(g.halfWidth+.1)});
  assert.strictEqual(step(initial,outside(-1),outside(1)),initial);
  const final=gates.reduce((s,gate)=>step(s,cross(gate,-1),cross(gate,1)),initial);
  assert.deepEqual(final,{nextGate:gates.length,finished:true,finishTime:123.45});
  assert.strictEqual(step(final,cross(end,-1),cross(end,1)),final);
 }
});

test('a timing gate exactly on a source junction is not omitted or doubled at finish',()=>{
 const e=(x,y)=>({a:[x,0],b:[y,0],length:y-x,width:6});
 assert.deepEqual(openSprintGates({path:[e(0,175),e(175,350)]}).map(g=>g.distance),[175,350]);
});
