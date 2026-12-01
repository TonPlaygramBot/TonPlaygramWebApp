import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BRIDGE,bridgeDeckHeight,tabakeveBridgeHeight} from '../webapp/src/games/tirana-tabakeve/quarterCore.mjs';
import {TABAKEVE_MAP_PLACE,bridgeNavigationPolyline} from '../webapp/src/games/tiranastreets-november/map/tabakeveNavigation.mjs';
import {buildMapGraph,findMapRoute} from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';

const routePoint=(x,z)=>({x,z});
const a=routePoint(615.54,113.98),b=routePoint(596.53,125.52);
const east=routePoint(620.4,111.52),west=routePoint(587.99,127.28);
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<.000001;
const xy=({x,z})=>({x,z});
const axis=(p)=>((p.x-BRIDGE.x)*Math.cos(BRIDGE.yaw)+(p.z-BRIDGE.z)*Math.sin(BRIDGE.yaw));
test('the searchable bridge pin matches the only rendered and climbable deck',()=>{
 assert.equal(TABAKEVE_MAP_PLACE.name,'Ura e Tabakëve');
 assert.equal(tabakeveBridgeHeight(TABAKEVE_MAP_PLACE.x,TABAKEVE_MAP_PLACE.z),bridgeDeckHeight(0));
 const r=(a,b,walk)=>({a:[a.x,a.z],b:[b.x,b.z],walk});
 const graph=buildMapGraph({roads:[r(east,a,false),r(a,b,true),r(b,west,false)],bounds:[550,50,700,200]},'walk');
 const walk=findMapRoute(graph,east,TABAKEVE_MAP_PLACE);
 assert(walk.reachable);
 assert.equal(walk.accessDistance,0);
});
test('samples the visible deck in both directions without changing the original route endpoints',()=>{
 for(const [start,finish,from,to] of [[east,west,a,b],[west,east,b,a]]){
  const original=[start,from,to,finish],out=bridgeNavigationPolyline(original);
  assert.equal(out[0],start);
  assert.equal(out.at(-1),finish);
  assert.deepEqual(xy(out[1]),from);
  assert.deepEqual(xy(out.at(-2)),to);
  const samples=out.slice(1,-1);
  assert(samples.length>=64&&samples.length<=67);
  assert(samples.some(p=>Math.abs(p.deckY-bridgeDeckHeight(0))<.001));
  for(const [i,p] of samples.entries()){
   assert(Math.abs(p.deckY-tabakeveBridgeHeight(p.x,p.z))<1e-9);
   if(i)assert(Math.sign(axis(p)-axis(samples[i-1]))===Math.sign(axis(to)-axis(from)));
  }
  assert.equal(original.length,4);
 }
});
test('supports a midway target without going past it and leaves transverse, nearby and far routes untouched',()=>{
 const p=routePoint(BRIDGE.x,BRIDGE.z),segment=bridgeNavigationPolyline([a,p]);
 assert.deepEqual(xy(segment.at(-1)),p);
 assert(segment.length>25&&segment.length<40);
 for(const line of [
   [routePoint(608,123),routePoint(604,116)],
   [routePoint(a.x+.35,a.z+.55),routePoint(b.x+.35,b.z+.55)],
   [routePoint(7,7),routePoint(17,17)],
   [p,p],
   [routePoint(10,11),p],
 ])assert.equal(bridgeNavigationPolyline(line),line);
});
