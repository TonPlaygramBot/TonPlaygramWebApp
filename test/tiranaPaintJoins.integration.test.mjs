import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STREET_DETAILS as detail} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {cycleBends} from '../webapp/src/games/tirana-street-detail/paintJoins.mjs';
import {detailedPath} from '../webapp/src/games/tirana-street-detail/centralCycleways.mjs';

test('shared paint remains finite across the map and uses fewer instances for the same original edge samples',t=>{
  const {samples,combined,cycleOwned,joins}=detail.paintStats;
  let edges=0,starts=0,ends=0,visible=0;
  for(const p of detail.decals){
    if(!['edge','cycle-bed','cycle-edge'].includes(p.kind))continue;
    const axialChange=p.w*Math.abs((p.endSlope??0)-(p.startSlope??0))/2;
    assert.ok(Number.isFinite(axialChange+p.d)&&p.d>axialChange);
    if(p.kind!=='edge')continue;
    edges++;
    if(p.startSlope!=null)starts++;
    if(p.endSlope!=null)ends++;
    if(Math.hypot(p.x-545.71,p.z+208.36)<220)visible++;
  }
  assert.equal(starts,joins);assert.equal(ends,joins);
  assert.equal(samples-combined-cycleOwned,edges);
  assert.ok(joins>10000&&edges<samples/2&&cycleOwned>900);
  assert.ok(visible<1200);
  const cycles=detail.cycles.filter(s=>!detailedPath(s));
  const joinsByKind={path:0,lane:0};
  for(const [s,f] of cycleBends(cycles))if(f.end)joinsByKind[s.kind]++;
  t.diagnostic(JSON.stringify({samples,combined,cycleOwned,edges,joins,visible,joinsByKind}));
});
