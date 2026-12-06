import assert from 'node:assert/strict';
import test from 'node:test';
import {usesMeasuredPavers as qualifies} from '../webapp/src/games/tirana-neighbourhood/urbanPaverSelection.mjs';
test('only mapped paving-stone pedestrian surfaces take the new material',()=>{
 const r={walk:true,tags:{surface:'paving_stones'}};
 assert.equal(qualifies(r),true);
 for(const variant of [{walk:false},{bridge:true},{tunnel:true},{highway:'steps'},{tags:{highway:'steps',surface:'paving_stones'}},{tags:{}},{tags:{surface:'concrete'}},{tags:{surface:'dirt'}},{tags:{surface:'asphalt'}}])
  assert.equal(qualifies({...r,...variant}),false);
});
