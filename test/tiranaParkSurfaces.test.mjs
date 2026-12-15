import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLD } from '../webapp/src/games/tiranastreets/shared/world.mjs';
import { HYDROGRAPHY } from '../webapp/src/games/tirana-environment/hydrography.mjs';
import { riverRing } from '../webapp/src/games/tirana-environment/riverShapeCore.mjs';
import { polygonHas, roadCorridor } from '../webapp/src/games/tirana-environment/surfaceCore.mjs';
import { clipParkSurfaces,parkTrackCuts } from '../webapp/src/games/tirana-environment/parkClip.mjs';

test('park turf does not cover a road, and parks outside the cutoff remain', () => {
 const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
 const result=clipParkSurfaces([rect(0,0,10,10),rect(20,20,30,30)],[rect(4,-1,6,11)]);
 assert.deepEqual(result.failures,[]);
 assert.ok(result.polygons.some(p=>polygonHas([2,2],p)));
 assert.ok(result.polygons.some(p=>polygonHas([25,25],p)));
 assert.ok(result.polygons.every(p=>!polygonHas([5,5],p)));
});

test('cross-cell parks keep long, diagonal and edge-adjacent road masks without scanning far corridors', () => {
 const parks=[[[-300,-180],[290,-180],[290,140],[-300,140]],[[370,1],[398,1],[398,18],[370,18]]];
 const roads=[
  {a:[-1000,-700],b:[1000,700],w:6},
  {a:[-900,142],b:[500,142],w:8},
  {a:[-20,-450],b:[-20,260],w:3,walk:true}
 ];
 const expected=clipParkSurfaces(parks,roads.map(r=>roadCorridor(r,r.walk?.2:2.5)));
 let remoteReads=0;
 const remote=Array.from({length:500},(_,i)=>({
  a:[1500+i,0],b:[1550+i,0],
  get w(){remoteReads++;return 3;}
 }));
 const result=clipParkSurfaces(parks,[],[...roads,...remote]);
 assert.deepEqual(result,expected);
 assert.equal(remoteReads,remote.length,'each distant width is read once for broad bounds only');
 assert.ok(result.polygons.every(p=>!polygonHas([0,0],p)&&!polygonHas([-20,90],p)&&!polygonHas([200,139],p)));
 assert.ok(result.polygons.some(p=>polygonHas([380,10],p)));
});

test('race clearance includes variable widths, coordinate pairs and the closing segment',()=>{
 const parks=[[[-20,-20],[60,-20],[60,60],[-20,60]]];
 const points=[[0,0],[40,0],[40,40],[0,40]];
 const course=points.map(([x,z])=>({x,z}));
 const cuts=parkTrackCuts({points,width:6});
 assert.deepEqual(cuts,parkTrackCuts({points:course,width:6}));
 course[1].width=12;
 const result=clipParkSurfaces(parks,parkTrackCuts({points:course,width:6}));
 assert.deepEqual(result.failures,[]);
 assert.ok(result.polygons.some(p=>polygonHas([20,20],p)));
 assert.ok(result.polygons.every(p=>!polygonHas([20,6],p)&&!polygonHas([0,20],p)&&!polygonHas([-2,-2],p)));
});

test('restored Tirana parks survive the near-coincident sweep seam', () => {
 const waterCuts=WORLD.water.flatMap(w=>Array.isArray(w)?[w]:(w.line||[]).slice(1).map((b,i)=>roadCorridor({a:w.line[i],b,w:w.width},.5)).filter(Boolean));
 const cuts=[...HYDROGRAPHY.paths.map(p=>riverRing(p)),...waterCuts,...WORLD.areas,...WORLD.buildings.map(b=>b.p)];
 const result=clipParkSurfaces(WORLD.parks,cuts,WORLD.roads);
 assert.deepEqual(result.failures,[]);
 assert.ok(result.polygons.length>=280);
});
