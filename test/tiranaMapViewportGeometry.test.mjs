import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createMapGeometryIndex,featureBounds,mapCellWindow} from '../webapp/src/games/tiranastreets-november/map/viewportGeometry.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
const forItems=(items)=>createMapGeometryIndex(items,featureBounds);
test('crossing geometry stays whole and spanning cells only emits a shape once',()=>{
 const cross=[[-1200,45],[1600,56]],polygon=[[-30,12],[30,12],[30,340],[-30,340]],far=[[2100,40],[2200,55]],long=[[-50000,0],[50000,0]];
 const query=forItems([cross,polygon,far,long]);
 assert.deepEqual(query(mapCellWindow({x:-30,z:0,w:64,h:120})),[cross,polygon,long]);
 assert.deepEqual(query(mapCellWindow({x:2100,z:32,w:300,h:64})),[far,long]);
});
test('small view uses the same buckets while panning with no boundary flicker',()=>{
 const rect={x:530,z:200,w:120,h:70};
 assert.deepEqual(mapCellWindow(rect),mapCellWindow({...rect,x:540,z:220}));
 assert.notDeepEqual(mapCellWindow(rect),mapCellWindow({...rect,x:510}));
});
test('exact city map keeps the active centre view bounded and whole map retains all data',()=>{
 const roads=createMapGeometryIndex(WORLD.roads,r=>featureBounds([r.a,r.b]));
 const buildings=createMapGeometryIndex(WORLD.buildings,b=>featureBounds(b.p));
 const view=mapCellWindow({x:-474,z:-260,w:900,h:900});
 const localRoads=roads(view),localBuildings=buildings(view);
 assert.ok(localRoads.length>0&&localRoads.length<WORLD.roads.length*.2);
 assert.ok(localBuildings.length>0&&localBuildings.length<WORLD.buildings.length*.2);
 const all=mapCellWindow({x:-30000,z:-30000,w:60000,h:60000});
 assert.equal(roads(all).length,WORLD.roads.length);
 assert.equal(buildings(all).length,WORLD.buildings.length);
 console.log(JSON.stringify({roadCount:localRoads.length,buildingCount:localBuildings.length,totalRoads:WORLD.roads.length,totalBuildings:WORLD.buildings.length}));
});
