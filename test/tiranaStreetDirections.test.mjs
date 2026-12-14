import test from 'node:test';
import assert from 'node:assert/strict';
import * as career from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';
import * as city from '../webapp/src/games/tiranastreets/map/mapCore.mjs';
import {navigationGuidance as guide} from '../webapp/src/games/tiranastreets-november/map/navigationGuidance.mjs';
import {navigationGuidance as cityGuide} from '../webapp/src/games/tiranastreets/map/navigationGuidance.mjs';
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
