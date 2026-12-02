import {test} from 'node:test';
import assert from 'node:assert/strict';
import {petroMarketRow} from '../webapp/src/games/tirana-tabakeve/petroMarketRow.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {QUARTER} from '../webapp/src/games/tirana-tabakeve/quarterData.mjs';

test('builds six unique original bays opposite the Big Market, with independent levels',()=>{
 const bays=petroMarketRow(NEIGHBOURHOOD);
 const by=Object.fromEntries(bays.map(b=>[b.name,b]));
 assert.equal(bays.length,6);
 assert.equal(Object.keys(by).length,6);
 const market=QUARTER.storefronts.find(b=>b.name==='Big Market'&&b.id==='node/11386381423');
 assert.ok(Math.hypot(by.BYREKTORE.x-market.x,by.BYREKTORE.z-market.z)<22);
 assert.equal(by.BYREKTORE.x,by['CENTURY 21 WEST'].x);
 assert.ok(by.BYREKTORE.base+by.BYREKTORE.height<by['CENTURY 21 WEST'].base);
 assert.ok(by['Celular.al'].x>by.BYREKTORE.x&&by.BYREKTORE.x>by.AKUAREL.x);
 assert.ok(by['SWISS ECO CLEANING'].base<by['WESTERN UNION'].base);
});
test('does not render speculative bays if the underlying map is unavailable',()=>{
 const {buildings,roads}=NEIGHBOURHOOD;
 assert.deepEqual(petroMarketRow({buildings:[],roads}),[]);
 assert.deepEqual(petroMarketRow({buildings,roads:[]}),[]);
 assert.deepEqual(petroMarketRow({buildings:buildings.map(b=>b.id==='651919189'?{...b,h:2.8}:b),roads}),[]);
});
