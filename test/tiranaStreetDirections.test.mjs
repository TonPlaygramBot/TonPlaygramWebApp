import test from 'node:test';
import assert from 'node:assert/strict';
import * as career from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';
import * as city from '../webapp/src/games/tiranastreets/map/mapCore.mjs';
import {navigationGuidance as guide} from '../webapp/src/games/tiranastreets-november/map/navigationGuidance.mjs';
import {navigationGuidance as cityGuide, mapDirections} from '../webapp/src/games/tiranastreets/map/navigationGuidance.mjs';
import {nearestAccess} from '../webapp/src/games/tiranastreets/map/routeAccess.mjs';

const road = (a,b,extra={})=>({a,b,...extra});
const map = roads=>({roads,bounds:[-5000,-5000,5000,5000]});
const point = (x,z)=>({x,z});
const curb=point(100,0);

for(const [name,engine,guidance] of [['Career',career,guide],['City',city,cityGuide]]){
  test(name+' keeps the last walk after parking and uses walking time for that part',()=>{
    const roads=map([road([0,0],[100,0])]),pin=point(100,8);
    const drive=engine.findMapRoute(engine.buildMapGraph(roads,'drive'),point(0,0),pin);
    const walk=engine.findMapRoute(engine.buildMapGraph(roads,'walk'),curb,pin);
    const onRoad=guidance(drive.points,{x:10,z:0,speed:15},pin,'drive');
    assert.equal(onRoad.etaSeconds,8);
    assert.equal(onRoad.remaining,98);
    const parking=guidance(drive.points,curb,pin,'drive');
    assert.equal(parking.instruction,'Park, then walk to the entrance');
    assert.equal(parking.arrived,false);
    assert.equal(guidance(walk.points,curb,pin).instruction,'Continue to the entrance');
    assert.equal(guidance(walk.points,point(100,3),pin).arrived,true);
    assert.equal(guidance(drive.points,point(91,0),curb,'drive').arrived,true);
  });

  test(name+' counts down from both full and refreshed last legs without hiding wrong turns',()=>{
    const pin=point(100,36);
    for(const route of [[point(0,0),curb],[curb]]){
      for(const z of [0,10,17,28,30]){
        const result=guidance(route,point(100,z),pin);
        assert.equal(result.remaining,36-z);
        assert.equal(result.arrived,z===30);
        if(!result.arrived){
          assert.equal(result.nextDistance,36-z);
          assert.equal(result.etaSeconds,Math.ceil((36-z)/4));
          assert.equal(result.direction,'destination');
        }
      }
      assert.equal(guidance(route,point(100,-20),pin).direction,'rejoin');
      assert.equal(guidance(route,point(125,20),pin).direction,'rejoin');
    }
    assert.equal(guidance([],point(100,28),pin).direction,'unavailable');
    // Close to the pin, but still on the first parallel street of a long detour.
    const loop=[point(90,25),point(0,25),point(0,0),curb];
    assert.equal(guidance(loop,point(90,25),pin).remaining,251);
  });

  test(name+' finds cross-cell access on long roads and keeps the exact access cutoff',()=>{
    const world=map([road([-3400,-128],[3400,-128])]);
    for(const [mode,limit] of [['walk',55],['drive',90]]){
      const graph=engine.buildMapGraph(world,mode);
      const route=engine.findMapRoute(graph,point(-129,-128-limit),point(129,-128+limit));
      assert.equal(route.reachable,true);
      assert.equal(route.accessDistance,limit);
      assert.ok(Math.abs(route.distance-258)<1e-8);
      assert.equal(engine.findMapRoute(graph,point(-129,-128-limit-.01),point(129,-128)).reachable,false);
      assert.equal(engine.findMapRoute(graph,point(129,-128),point(-129,-128-limit-.01)).reachable,false);
    }
  });
}

test('an equal-distance street in a later grid cell still wins when first in the source graph',()=>{
  const graph=career.buildMapGraph(map([
    road([132,0],[132,100]),road([124,0],[124,100])
  ]));
  assert.equal(nearestAccess(graph,point(128,40),55).edge,0);
  assert.equal(career.findMapRoute(graph,point(128,40),point(132,90)).reachable,true);
  assert.equal(career.findMapRoute(graph,point(128,40),point(124,90)).reachable,false);
});

test('the index is reused and only nearby segments are inspected on repeated walking queries',()=>{
  const graph=career.buildMapGraph(map(Array.from({length:90},(_,i)=>road([i*40,0],[i*40,100]))));
  const counts=[];
  graph.edges=new Proxy(graph.edges,{get(target,key){
    if(typeof key==='string'&&/^\d+$/.test(key))counts.push(Number(key));
    return target[key];
  }});
  assert.equal(nearestAccess(graph,point(2,50),55).edge,0);
  counts.length=0;
  assert.equal(nearestAccess(graph,point(202,50),55).edge,5);
  assert.ok(counts.length>0 && counts.length<10);
});


test('preview and live directions share the route projection, including the gap before the first turn',()=>{
  const route=[point(0,0),point(0,100),point(70,100),point(70,50)];
  const pin=point(82,50);
  for(const mode of ['walk','drive']){
    for(const player of [point(10,20),point(50,30),point(10,100),point(70,50)]){
      const {steps,guidance}=mapDirections(route,player,pin,mode);
      assert.deepEqual(guidance,guide(route,player,pin,mode));
      assert.equal(steps.at(-1).distance,guidance.remaining);
      assert.deepEqual(steps.at(-1).point,pin);
      for(let i=1;i<steps.length;i++)assert.ok(steps[i].distance>steps[i-1].distance);
      if(guidance.direction!=='destination'){
        assert.equal(steps[0].direction,guidance.direction);
        assert.equal(steps[0].distance,guidance.nextDistance);
      }
    }
  }
  const {steps}=mapDirections(route,point(10,20),pin,'drive');
  assert.deepEqual(steps.map(s=>s.distance),[90,160,210,222]);
  assert.deepEqual(steps.map(s=>s.point),[...route.slice(1),pin]);
  assert.deepEqual(steps.map(s=>s.instruction),['Turn left','Turn left','Park, then walk','Destination']);
});

test('skip short bends after arrival while still warning about turns on a nearby parallel street',()=>{
  const end=point(50,0),player=point(0,0);
  const route=[player,point(48,0),point(48,2),point(50,2),end];
  const {steps,guidance}=mapDirections(route,player,end);
  assert.equal(guidance.direction,'straight');
  assert.deepEqual(steps.map(s=>s.point),[end]);
  const loop=[player,point(48,0),point(48,100),point(50,100),end];
  const preview=mapDirections(loop,player,end);
  assert.equal(preview.guidance.direction,'right');
  assert.equal(preview.steps.length,4);
  assert.deepEqual(preview.steps[0].point,loop[1]);
});

test('single-point access, arrival and invalid routes produce no phantom turns',()=>{
  const pin=point(12,0),origin=point(0,0);
  const approach=mapDirections([origin],point(4,0),pin);
  assert.deepEqual(approach.steps,[{point:pin,direction:'destination',instruction:'Destination',distance:8}]);
  assert.deepEqual(mapDirections([origin],point(10,0),pin).steps,[]);
  assert.deepEqual(mapDirections([point(NaN,0)],origin,pin).steps,[]);
  assert.deepEqual(mapDirections([],origin,null),{guidance:null,steps:[]});
});
