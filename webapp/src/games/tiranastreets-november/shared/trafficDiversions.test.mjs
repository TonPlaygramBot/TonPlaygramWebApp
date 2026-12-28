import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diversionDistance, openExits, setTrafficDiversions, trafficDiversions } from './trafficDiversions.mjs';

test('a bus diverts one turn earlier than a car when only a narrow street bypasses the closure', () => {
  const nodes = [[0,120],[0,95],[0,60],[0,-100],[50,95],[50,60]];
  const links = nodes.map(() => []);
  function road(from, to, busLane = true) {
    const a = nodes[from], b = nodes[to];
    const edge = { from, to, w: busLane ? 8 : 4, len: Math.hypot(b[0]-a[0],b[1]-a[1]), lane: 0, busLane };
    links[from].push(edge);
    return edge;
  }
  road(0, 1);
  const approach = road(1, 2), detour = road(1, 4);
  const closed = road(2, 3), narrow = road(2, 5, false);
  const point = (edge, t = 1) => {
    const a = nodes[edge.from], b = nodes[edge.to];
    return { x: a[0]+(b[0]-a[0])*t, z: a[1]+(b[1]-a[1])*t };
  };
  const state = { mode:'solo', npcs:[] }, graph = { nodes, links };
  setTrafficDiversions(state, [{ district:1, x:0, z:0, s:0, c:1, length:70 }]);
  const plan = trafficDiversions(state, graph, point, () => true);
  assert.ok(plan.blocked.has(closed));
  assert.ok(plan.busAvoid.has(approach) && !plan.avoid.has(approach));
  assert.deepEqual(openExits(plan, links[1], 0, true), [detour]);
  assert.deepEqual(openExits(plan, links[1], 0, false), [approach, detour]);
  assert.deepEqual(openExits(plan, links[2], 1, false), [narrow]);
  assert.equal(trafficDiversions({ npcs:[] }, graph, point, () => true), undefined);
  setTrafficDiversions(state, []);
  assert.equal(trafficDiversions(state), undefined);
  assert.deepEqual(links[1], [approach, detour]);
});

function city(nodes,lanes,centres) {
  const links=nodes.map(()=>[]);
  const edges=lanes.map(([from,to,busLane=true])=>{
    const [x,z]=nodes[from], [u,v]=nodes[to];
    const e={from,to,w:7,len:Math.hypot(u-x,v-z),lane:0,busLane};
    links[from].push(e);
    return e;
  });
  const point=(e,t=1)=>{
    const [x,z]=nodes[e.from], [u,v]=nodes[e.to];
    return {x:x+t*(u-x),z:z+t*(v-z)};
  };
  const streets=centres.map(([x,z],district)=>({district,x,z,s:0,c:1,length:70}));
  const state={mode:'solo',npcs:[]};
  setTrafficDiversions(state,streets);
  return {plan:trafficDiversions(state,{nodes,links},point,()=>true),links,edges};
}

test('simultaneous street closures backtrack past a fork to the last usable side street',()=>{
  const {plan,links,edges}=city(
    [[0,110],[0,90],[0,40],[-60,-35],[60,-35],[-60,90]],
    [[0,1],[1,2],[2,3],[2,4],[1,5]],
    [[-60,0],[60,0]]);
  assert.ok(plan.avoid.has(edges[1]));
  assert.deepEqual(openExits(plan,links[1],0,false),[edges[4]]);
  assert.deepEqual(openExits(plan,links[2],1,false,{x:0,z:40}),[]);
});

test('a car turns back only where the reverse lane exists, a bus waits on a one-way feeder',()=>{
  const {plan,links,edges}=city([[0,80],[0,40],[0,-40]],[[0,1],[1,0,false],[1,2]],[[0,0]]);
  assert.deepEqual(openExits(plan,links[1],0,false),[edges[1]]);
  assert.deepEqual(openExits(plan,links[1],0,true),[]);
});

test('only vehicles caught inside can use a directed escape, never a circular or bus-ineligible path',()=>{
  const {plan,links,edges}=city(
    [[0,0],[0,-15],[0,-30],[45,-15],[75,-15]],
    [[0,1],[1,0],[1,2],[2,1],[1,3,false],[3,4]],[[0,0]]);
  assert.deepEqual(openExits(plan,links[0],5,false,{x:0,z:16}),[]);
  assert.deepEqual(openExits(plan,links[0],5,false,{x:0,z:0}),[edges[0]]);
  assert.deepEqual(openExits(plan,links[1],0,false,{x:0,z:-15}),[edges[4]]);
  assert.deepEqual(openExits(plan,links[1],0,true,{x:0,z:-15}),[]);
});

test('a lane leaving one closure is clipped at the next, including offset approaches',()=>{
  const {plan,edges:[e]}=city([[0,0],[0,-320]],[[0,1]],[[0,0],[0,-170]]);
  const end={x:0,z:-320};
  assert.equal(diversionDistance(plan,e,{x:0,z:0},end,320),154);
  assert.equal(diversionDistance(plan,e,{x:0,z:-154},end,166),0);
  assert.equal(diversionDistance(plan,e,{x:0,z:-160},end,160),Infinity);
  const d=Math.hypot(2,200);
  assert.ok(Math.abs(diversionDistance(plan,e,{x:2,z:-120},end,d)-34*d/200)<1e-6);
});
