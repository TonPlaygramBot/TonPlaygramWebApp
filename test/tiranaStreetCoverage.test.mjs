import test from 'node:test';
import assert from 'node:assert/strict';
import {auditInventory} from '../scripts/tirana-street-coverage.mjs';
const road={id:'way-1:0',a:[499,0],b:[501,0],name:'Rruga'};
const world={roads:[road,{...road,a:road.b,b:road.a,id:'duplicate'},{...road,bridge:true,layer:1},{a:[5,5],b:[6,6]},{}]};
const state=auditInventory(world);
const base=state.segments.find(s=>s.names.length&&!s.bridge);
const allowed={id:base.id,side:'left',view:'current',captureMonth:'2026-06',checkedMonth:'2026-12',freshnessReason:'independent date check'};
test('deduplicates observed geometry by grade while retaining unnamed roads and row provenance',()=>{
 assert.equal(state.totals.uniqueSegments,3);assert.equal(state.totals.namedSegments,2);
 assert.equal(state.totals.invalidRows,1);assert.equal(base.cell,'1,0');
 assert.deepEqual(base.sourceIds,['duplicate','way-1:0']);
 assert.deepEqual(auditInventory({roads:[...world.roads].reverse()}),state);
});
test('never credits a one-sided or historical inspection as complete',()=>{
 const historical={...allowed,side:'right',view:'historical'};
 assert.equal(auditInventory(world,[allowed,historical]).totals.fullReference,0);
 assert.equal(auditInventory(world,[allowed,{...allowed,side:'right'}]).totals.fullReference,1);
 assert.equal(auditInventory(world,[allowed,{...allowed,side:'right'}]).totals.fullRuntime,0);
});
test('requires known identities, explicit freshness and both actual games for a finished side',()=>{
 const pass={...allowed,runtime:'passed',games:{streets:true,racing:true},checks:{carriageway:true,sidewalk:true,facades:true,streetFurniture:true}};
 assert.throws(()=>auditInventory(world,[{...allowed,id:'missing'}]),/Unknown/);
 assert.throws(()=>auditInventory(world,[allowed,allowed]),/Duplicate/);
 assert.throws(()=>auditInventory(world,[{...allowed,freshnessReason:''}]),/freshness/);
 assert.throws(()=>auditInventory(world,[{...pass,games:{streets:true}}]),/both games/);
 assert.equal(auditInventory(world,[pass,{...pass,side:'right'}]).totals.fullRuntime,1);
});
