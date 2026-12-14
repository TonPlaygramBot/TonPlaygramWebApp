import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {hash,inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {RESIDENTIAL_YARD_ROWS as base} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS as rows,YARD_INFILL_STATS as stats} from '../webapp/src/games/tirana-environment/yardInfillData.mjs';
import {yardGroups,closedYard,yardCoverage} from '../webapp/scripts/tirana/auditYardCoverage.mjs';

test('each complete perimeter surrounds its own house, including the extended four- and six-sided yards',()=>{
  const houses=new Map(WORLD.buildings.map(b=>[hash(b.id),b]));
  const groups=yardGroups([...base,...rows]);
  const previous=yardGroups(base);
  const changes=yardGroups(rows);
  assert.equal(changes.size,stats.sites);
  assert.equal(rows.length,stats.rows);
  let gates=0,extended=0,closed=0;
  const finishes=new Set();
  for(const [id,changeset] of changes){
    const house=houses.get(id);
    assert.ok(house);
    const old=previous.get(id);
    if(old){
      assert.equal(old.length,1);
      extended++;
    }
    for(const row of changeset){
      const [x,z,u,v,h,style,gap]=row;
      assert.ok(row.every(Number.isFinite));
      assert.equal(row[10],1);
      const length=Math.hypot(x-u,z-v);
      assert.ok(length>=.7&&h>=.8);
      if(old)assert.deepEqual([h,style],old[0].slice(4,6));
      finishes.add(style);
      if(!gap)continue;
      gates++;
      assert.ok(!old);
      assert.ok(gap>=1.42&&gap<=3.14&&length-gap>=2.1);
    }
    const yard=groups.get(id);
    if(!closedYard(yard))continue;
    closed++;
    const ring=yard.map(r=>r.slice(0,2));
    assert.ok(house.p.every(v=>inside(...v,ring)),`enclosure misses host ${id}`);
  }
  assert.equal(finishes.size,4);
  assert.deepEqual([gates,extended,closed],[stats.gates,stats.extended,stats.closed]);
});

test('a broken or detached run never counts as a full perimeter',()=>{
  const gate=[0,0,12,0,1,0,3],right=[12,0,12,10],back=[12,10,0,10],left=[0,10,0,0];
  assert.equal(closedYard([gate,back,left,right]),true);
  assert.equal(closedYard([gate,back,left,[12,0,12,9.99]]),false);
  assert.equal(closedYard([gate,back,left,right,[15,0,16,0],[16,0,15,0]]),false);
  assert.equal(closedYard([gate.slice(0,4),back,left,right]),false);
});

test('city coverage distinguishes the house survey, inferred shells, entrances and closed rings',()=>{
  const {buildingRecords,hosts,specificHouseTags,withoutMappedShops,tiles}=yardCoverage();
  assert.equal(tiles.reduce((n,t)=>n+t.models,0),buildingRecords);
  assert.equal(tiles.reduce((n,t)=>n+t.changed,0),stats.sites);
  assert.equal(tiles.reduce((n,t)=>n+t.gated,0),hosts.after.gated);
  assert.equal(tiles.reduce((n,t)=>n+t.closed,0),hosts.after.enclosed);
  assert.ok(tiles.filter(t=>t.changed>0).length>=60);
  assert.equal(hosts.after.enclosed-hosts.before.enclosed,stats.closed);
  assert.equal(hosts.after.gated-hosts.before.gated,stats.gates);
  assert.equal(hosts.after.hasBoundary-hosts.before.hasBoundary,stats.sites-stats.extended);
  assert.equal(specificHouseTags.after.total,567);
  assert.equal(withoutMappedShops.after.total,558);
  assert.equal(withoutMappedShops.after.noYardRows,0);
  assert.equal(specificHouseTags.after.noYardRows,9);
  assert.equal(specificHouseTags.after.gated,356);
  assert.equal(specificHouseTags.after.enclosed,206);
});
