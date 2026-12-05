import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {URBAN_RACE_ROUTES} from '../webapp/src/games/kartroyale/urban-race-routes.mjs';
import {checkResidentialInfill} from '../webapp/scripts/validate-tirana-residential-infill.mjs';

// Fixture only, not a live map addition. Visual reference corroborates a
// detached villa (not apartments); floor height is an estimate for testing.
const villa=JSON.parse(readFileSync(new URL('./fixtures/tirana-pasho-hysa-shell.json',import.meta.url),'utf8'));
const worlds=[['streets/racing',streets],['alternate streets',november]];
test('checked villa clears the two active worlds and all selectable race routes',()=>{
 const r=checkResidentialInfill(villa,worlds,URBAN_RACE_ROUTES);
 assert.deepEqual(r.reasons,[]);
 assert.equal(r.accepted,true);
 assert.equal(r.worlds.length,2);
 for(const w of r.worlds){assert.ok(w.nearestRoad<45);assert.ok(w.extraRoadBuffer>0);}
 assert.ok(r.routeClearance>500);
});
test('unreviewed geometry, road overlap, existing footprint and missing world fail closed',()=>{
 const checked=(item,ww=worlds)=>checkResidentialInfill(item,ww,URBAN_RACE_ROUTES);
 assert.match(checked({...villa,visualSource:''}).reasons[0],/missing source/);
 assert.match(checked(villa,worlds.slice(1)).reasons[0],/both gameplay/);
 const duplicate=checked(villa,[[worlds[0][0],{...streets,buildings:[...streets.buildings,villa]}],worlds[1]]);
 assert.ok(duplicate.reasons.some(r=>/existing building ID/.test(r)));
 assert.ok(duplicate.reasons.some(r=>/overlaps/.test(r)));
 const center=villa.p.reduce(([x,z],p)=>[x+p[0]/4,z+p[1]/4],[0,0]);
 const road={a:[center[0]-30,center[1]],b:[center[0]+30,center[1]],w:6};
 const crossing=checked(villa,[[worlds[0][0],{...streets,roads:[...streets.roads,road]}],worlds[1]]);
 assert.ok(crossing.reasons.some(r=>/inside road/.test(r)));
});
