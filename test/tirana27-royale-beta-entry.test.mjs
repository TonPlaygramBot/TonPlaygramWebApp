import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ROYALE_VS_AI_MODE,ROYALE_VS_AI_URL,royaleVsAiEnabled} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleBetaEntry.mjs';
test('VS AI requires an explicit build-time release switch outside development',()=>{
  for(const VITE_TIRANA_ROYALE_VS_AI of [undefined,'0','false','true',false,1]){
    assert.equal(royaleVsAiEnabled({DEV:false,VITE_TIRANA_ROYALE_VS_AI}),false);
  }
  assert.equal(royaleVsAiEnabled({DEV:false,VITE_TIRANA_ROYALE_VS_AI:'1'}),true);
  assert.equal(royaleVsAiEnabled({DEV:true}),true);
});
test('VS AI targets the real Tirana 27 mode, not a separate game or Online',()=>{
  const link=new URL(ROYALE_VS_AI_URL,'https://local.invalid');
  assert.equal(link.pathname,'/games/tiranastreets');
  assert.equal(link.searchParams.get('mode'),ROYALE_VS_AI_MODE);
  assert.notEqual(ROYALE_VS_AI_MODE,'online');
});
