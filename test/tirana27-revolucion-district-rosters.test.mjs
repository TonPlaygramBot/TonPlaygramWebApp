import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, joinTour } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { districts, toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { officerCount } from '../webapp/src/games/tiranastreets-november/revolucion/crowdLayout.mjs';
import { preset, startSession } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';

function roster(crowd) {
  const {agents}=crowd;
  const marchers=agents.filter(a=>a.faction==='marcher').length;
  const fnsh=agents.filter(a=>a.unit==='fnsh').length;
  return [marchers,fnsh];
}

test('Free gatherings retain their headcounts and leave Operacionalja to the city',()=>{
  for(const [i,count] of [30,60,100].entries()) {
    const check=(district,expected)=>{
      const {crowd}=startSession({...preset('free'),count,district});
      assert.equal(crowd.agents.length,count);
      assert.deepEqual(roster(crowd),expected);
      assert.equal(expected[0],count-officerCount(count,district));
      assert.ok(!crowd.agents.some(a=>a.unit==='operacionalja'));
      const legacy=startSession({...preset('sandbox'),count,district});
      assert.ok(legacy.crowd.agents.some(a=>a.unit==='operacionalja'));
      assert.ok(crowd.agents.some(a=>a.unit==='shqiponjat'));
    };
    check(1,[[22,3],[43,7],[72,11]][i]);
    for(const district of [4,5])check(district,[[18,10],[36,20],[60,32]][i]);
    for(const district of [2,3,6])check(district,[[22,2],[43,4],[72,6]][i]);
  }
});

test('changing streets retains the selected density without accumulating extra participants',()=>{
  for (const count of [30,60,100]) {
    const s=begin(0,false,{...preset('free'),count});
    const original=s.session.crowd;
    const visited=new Map([[0,original]]);
    if(count===100)assert.equal(roster(original)[0],70);
    for(const next of [1,4,5,1,0]){
      assert.ok(walkOut(s,next));
      Object.assign(s.player,toLocal(s.tour.district,districts[next]));
      assert.ok(joinTour(s));
      const crowd=s.session.crowd;
      assert.equal(s.tour.district,next);
      assert.equal(crowd.agents.length,count);
      const direct=startSession({...preset('free'),count,district:next});
      assert.deepEqual(roster(crowd),roster(direct.crowd));
      if(visited.has(next))assert.equal(crowd,visited.get(next));
      visited.set(next,crowd);
    }
  }
});
