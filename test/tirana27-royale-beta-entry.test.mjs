import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ROYALE_VS_AI_MODE,ROYALE_VS_AI_URL,royaleVsAiEnabled} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleBetaEntry.mjs';
test('the public VS AI beta can be disabled without changing its standing route',()=>{
  assert.equal(royaleVsAiEnabled({DEV:false}),true);
  assert.equal(royaleVsAiEnabled({DEV:false,VITE_TIRANA_ROYALE_VS_AI:'1'}),true);
  assert.equal(royaleVsAiEnabled({DEV:false,VITE_TIRANA_ROYALE_VS_AI:'0'}),false);
  assert.equal(royaleVsAiEnabled({DEV:true,VITE_TIRANA_ROYALE_VS_AI:'0'}),false);
});
test('VS AI targets the real Tirana 27 mode, not a separate game or Online',()=>{
  const link=new URL(ROYALE_VS_AI_URL,'https://local.invalid');
  assert.equal(link.pathname,'/games/tiranastreets');
  assert.equal(link.searchParams.get('mode'),ROYALE_VS_AI_MODE);
  assert.notEqual(ROYALE_VS_AI_MODE,'online');
});
