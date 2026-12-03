import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {facadeBillboardModels,FACADE_BILLBOARD_PROVENANCE} from '../webapp/src/games/tirana-street-life/facadeBillboards.mjs';

test('four separate elevated site boards fit the stored façade faces, avoid existing roadside boards and reuse box+sign primitives',()=>{
 const boards=facadeBillboardModels(WORLD,STREET_LIFE.advertising);
 assert.equal(boards.length,4);
 assert.equal(new Set(boards.map(b=>b.id)).size,4);
 assert.deepEqual(boards.map(b=>b.signs[0].text),['TIRANË NË LËVIZJE','ETC GALERIA','TIRANA NË AKSION','NË BREGDET']);
 for(const board of boards){
  assert.ok(pointInUrbanBounds(board,4));
  const provenance=FACADE_BILLBOARD_PROVENANCE.find(p=>p.id===board.id);
  assert.match(provenance.reference,/^https:\/\//);
  const building=WORLD.buildings.find(b=>b.id===provenance.building);
  const edge=facadeEdges(building.p).find(e=>Math.abs((board.x-e.a[0])*e.nx+(board.z-e.a[1])*e.nz)<.001&&Math.abs(Math.sin(board.yaw)-e.nx)<.0001&&Math.abs(Math.cos(board.yaw)-e.nz)<.0001);
  const [plate]=board.parts,[sign]=board.signs;
  assert.equal(plate.shape,'box'); assert.ok(edge&&plate.s[0]+.8<edge.length);
  assert.ok(Math.abs(Math.sin(board.yaw)-edge.nx)<.0001&&Math.abs(Math.cos(board.yaw)-edge.nz)<.0001);
  assert.ok(sign.plain&&sign.frontage&&sign.p[1]-sign.s[1]/2>5);
  assert.ok(plate.p[2]+plate.s[2]/2<.56&&sign.p[2]>plate.p[2]+plate.s[2]/2);
 }
});

test('rejects duplicates and blocked corridors without mutating the registries',()=>{
 const boards=facadeBillboardModels(WORLD,STREET_LIFE.advertising);
 const [zogu,etc,ring,wrap]=boards;
 const existing=[...STREET_LIFE.advertising,{id:'nearby-surveyed-board',x:zogu.x+.8,z:zogu.z-1}];
 assert.deepEqual(facadeBillboardModels(WORLD,existing),[etc,ring,wrap]);
 assert.deepEqual(facadeBillboardModels(WORLD,STREET_LIFE.advertising,(x,z)=>Math.hypot(x-etc.x,z-etc.z)<.5),[zogu,ring,wrap]);
 assert.deepEqual(facadeBillboardModels({...WORLD,buildings:[]}),[]);
 assert.equal(existing.length,STREET_LIFE.advertising.length+1);
});

test('July Street View improvements remain independently attached, elevated, and correctly aspect-matched',()=>{
 const boards=facadeBillboardModels(WORLD,STREET_LIFE.advertising);
 const led=boards.find(board=>board.id==='facade-board:ring-zogu-ledwall');
 const wrap=boards.find(board=>board.id==='facade-board:ring-neighbour-wrap');
 assert.ok(led&&wrap);
 for(const [board,host,vertical] of [[led,'449527787',false],[wrap,'576628688',true]]){
  const source=FACADE_BILLBOARD_PROVENANCE.find(entry=>entry.id===board.id);
  assert.equal(source.building,host);
  assert.match(source.reference,/3ny9v8d_o1oTvYFxI-D2Ew/);
  const [sign]=board.signs;
  assert.equal(sign.s[1]>sign.s[0],vertical);
  assert.ok(sign.p[1]+sign.s[1]/2<WORLD.buildings.find(b=>b.id===host).h);
  assert.ok(!facadeBillboardModels(WORLD,[{id:board.id,x:board.x,z:board.z}]).some(b=>b.id===board.id));
 }
});
