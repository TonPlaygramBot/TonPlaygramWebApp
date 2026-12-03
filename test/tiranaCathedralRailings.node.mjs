import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
  CATHEDRAL_RAIL_RUNS,
  splitCathedralRailRun
} from '../webapp/src/games/tirana-environment/cathedralRailingLayout.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {clearRoadSegment} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {segmentDistance} from '../webapp/src/games/tiranastreets/shared/streetLayout.mjs';

test('short runs use separate observed cathedral styles, with no road or footpath crossings',()=>{
  const counts={scroll:0,'dark-picket':0,'gold-picket':0};
  for(const run of CATHEDRAL_RAIL_RUNS){
    const panels=splitCathedralRailRun(run,undefined,clearRoadSegment);
    assert.equal(panels.length,splitCathedralRailRun(run).length,run.id);
    for(const panel of panels){
      counts[panel.profile]++;
      for(const point of [panel.start,panel.center,panel.end]){
        assert.ok(!WORLD.roads.some(r=>segmentDistance(...point,r.a,r.b)<r.w/2+.26),run.id);
      }
    }
  }
  assert.deepEqual(counts,{scroll:12,'dark-picket':11,'gold-picket':18});
});

test('approach gaps remain open at both cathedrals',()=>{
  const byId=Object.fromEntries(CATHEDRAL_RAIL_RUNS.map(r=>[r.id,r]));
  for(const [before,after,width] of [
    ['orthodox-curb-north','orthodox-curb-south',10],
    ['orthodox-steps-north','orthodox-steps-south',12],
    ['st-paul-west','st-paul-east',4]
  ]){
    const a=byId[before].b,b=byId[after].a;
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])>=width);
  }
});

test('a race exclusion removes intersecting panels rather than spanning the gap',()=>{
  for(const run of CATHEDRAL_RAIL_RUNS){
    assert.deepEqual(splitCathedralRailRun(run,()=>true,clearRoadSegment),[]);
    const panels=splitCathedralRailRun(run,undefined,clearRoadSegment);
    const first=panels[0];
    assert.ok(first);
    const remaining=splitCathedralRailRun(run,(x,z,pad)=>{
      assert.ok(pad>1);
      return Math.hypot(x-first.center[0],z-first.center[1])<.3;
    },clearRoadSegment);
    assert.deepEqual(remaining,panels.slice(1));
  }
});

test('shared park layer mounts and disposes its one decorative rail layer',()=>{
  const park=readFileSync(new URL('../webapp/src/games/tirana-environment/ParkAttractions.ts',import.meta.url),'utf8');
  assert.equal(park.match(/new CathedralRailings\(options\)/g)?.length,1);
  assert.match(park,/this\.group\.add\([^\n]*this\.cathedralRailings\.group\)/);
  assert.match(park,/this\.cathedralRailings\.update\(viewer,battery\)/);
  assert.match(park,/this\.cathedralRailings\.dispose\(\)/);
});
