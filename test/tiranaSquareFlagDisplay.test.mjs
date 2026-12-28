import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {squareFlagDisplaySite,squareFlagDisplayVisible} from '../webapp/src/games/tiranastreets-november/street-career/city/squareFlagDisplay.mjs';
import {districts} from '../webapp/src/games/tiranastreets-november/revolucion/districtLocations.mjs';
const world=JSON.parse(readFileSync(new URL('../webapp/public/assets/tirana-streets/world.json',import.meta.url),'utf8'));
test('visual display chooses a deterministic safe position in the existing square',()=>{
 const first=squareFlagDisplaySite(world,districts[0]);
 assert.ok(first);
 assert.deepEqual(first,squareFlagDisplaySite(world,districts[0]));
 assert.ok(Number.isFinite(first.heading));
 assert.equal(squareFlagDisplaySite({...world,areas:[]},districts[0]),null);
 assert.equal(squareFlagDisplaySite({...world,roads:[]},districts[0]),null);
 const occupied={...world,buildings:[...world.buildings,{p:[[-500,-500],[500,-500],[500,500],[-500,500]]}]};
 assert.equal(squareFlagDisplaySite(occupied,districts[0]),null);
});
test('only shown in the active square and within the display budget',()=>{
 const site=squareFlagDisplaySite(world,districts[0]);
 assert.equal(squareFlagDisplayVisible(site,true,{x:site.x+10,z:site.z},false),true);
 assert.equal(squareFlagDisplayVisible(site,false,{x:site.x+10,z:site.z},false),false);
 assert.equal(squareFlagDisplayVisible(site,true,{x:site.x+70,z:site.z},false),false);
 assert.equal(squareFlagDisplayVisible(site,true,{x:site.x+40,z:site.z},true),false);
 assert.equal(squareFlagDisplayVisible(null,true,site,false),false);
 assert.equal(squareFlagDisplayVisible(site,true,site,false),false);
});
