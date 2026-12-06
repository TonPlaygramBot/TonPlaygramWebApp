import assert from 'node:assert/strict';
import test from 'node:test';
import {ROYALE_WEEKLY_KEY,WEEKLY_TURI_PALETTE,newRoyaleWeeklyRun,readRoyaleWeekly,settleRoyaleWeekly} from './royaleWeekly.mjs';
import {availableTuriOutfits,normalizeTuriOutfit,prepareTuriWardrobe,selectedTuriOutfit,selectTuriOutfit,
 TURI_OUTFITS,TURI_WEEKLY_OUTFIT} from '../turiWardrobe.mjs';

const day=86400000, now=Date.UTC(2026,11,6,12);
const memory=()=>{
 const data=new Map();
 return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
};
const completion=(overrides={})=>({source:'match-end',landed:true,playerId:'local',snapshot:{
 elapsed:31,remaining:12,playerEliminated:true,winnerId:null,result:null,...overrides}});
const round=()=>newRoyaleWeeklyRun('vs-ai',now-60000);

test('one match counts once and no replay, practice, unlanded session, abort or no-spawn result counts',()=>{
 const storage=memory(),run=round();
 assert.equal(newRoyaleWeeklyRun('practice',now),null);
 assert.equal(newRoyaleWeeklyRun('online',now),null);
 for(const sample of [{...completion(),source:'replay'},{...completion(),source:'abort'},
  {...completion(),landed:false},completion({playerEliminated:false,result:'No valid opponent spawn points'})])
   assert.equal(settleRoyaleWeekly(run,sample,now,storage).updated,false);
 assert.equal(settleRoyaleWeekly({...run},completion(),now,storage).updated,false);
 assert.equal(settleRoyaleWeekly(run,completion(),now,storage).updated,true);
 assert.equal(settleRoyaleWeekly(run,completion(),now,storage).updated,false);
 assert.equal(readRoyaleWeekly(now,storage).rounds,1);
});

test('two completed rounds plus a real top-five finish after 25 seconds unlocks once',()=>{
 const storage=memory();
 assert.equal(settleRoyaleWeekly(round(),completion({elapsed:24.9,remaining:3}),now,storage).progress.placed,false);
 const ordinary=settleRoyaleWeekly(round(),completion({remaining:5}),now,storage);
 assert.equal(ordinary.progress.rounds,2);
 assert.equal(ordinary.progress.unlocked,false);
 assert.equal(settleRoyaleWeekly(round(),completion({remaining:0,result:'Draw'}),now,storage).progress.placed,false);
 const progress=settleRoyaleWeekly(round(),completion({remaining:4}),now,storage);
 assert.equal(progress.unlockedNow,true);
 assert.deepEqual([progress.progress.rounds,progress.progress.placed,progress.progress.unlocked],[2,true,true]);
 const later=settleRoyaleWeekly(round(),completion({remaining:1,winnerId:'local',result:'You win',playerEliminated:false}),now,storage);
 assert.equal(later.unlockedNow,false);
 assert.equal(later.progress.rounds,2);
});

test('UTC Monday resets objectives, not an already earned palette; quota failure keeps the tab usable',()=>{
 const storage=memory(), quota={getItem:storage.getItem,setItem(){throw new Error('quota');}};
 assert.equal(settleRoyaleWeekly(round(),completion(),now,quota).progress.rounds,1);
 assert.equal(settleRoyaleWeekly(round(),completion({remaining:1}),now,quota).unlockedNow,true);
 const original=readRoyaleWeekly(now,quota);
 assert.equal(original.resetAt,Date.UTC(2026,11,7));
 const monday=readRoyaleWeekly(now+day,quota);
 assert.deepEqual([monday.rounds,monday.placed,monday.unlocked],[0,false,true]);
 const blocked={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');}};
 assert.equal(readRoyaleWeekly(now,blocked).unlocked,false);
 assert.equal(settleRoyaleWeekly(round(),completion(),now,blocked).updated,true);
});

test('existing four palettes stay available; the earned palette drives the recognized Turi clothing material',()=>{
 const storage=memory(),restore=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
 try{
  assert.equal(availableTuriOutfits().length,4);
  assert.equal(normalizeTuriOutfit(WEEKLY_TURI_PALETTE),'original');
  const t=Date.now();
  settleRoyaleWeekly(newRoyaleWeeklyRun('vs-ai',t-80000),completion(),t,storage);
  settleRoyaleWeekly(newRoyaleWeeklyRun('vs-ai',t-90000),completion({remaining:4}),t,storage);
  assert.equal(TURI_OUTFITS.length,4);
  assert.equal(availableTuriOutfits().length,5);
  assert.equal(selectTuriOutfit(WEEKLY_TURI_PALETTE),WEEKLY_TURI_PALETTE);
  assert.equal(selectedTuriOutfit(),WEEKLY_TURI_PALETTE);
  const cloth={name:'model',isMeshStandardMaterial:true,map:{},onBeforeCompile(){},customProgramCacheKey(){return 'test';}};
  const head={name:'Turi multi-view head'};
  const rig={traverse(visit){visit({isSkinnedMesh:true,material:[cloth,head]});}};
  const controls=prepareTuriWardrobe(rig,selectedTuriOutfit());
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>',uniforms:{}};
  cloth.onBeforeCompile(shader);
  assert.deepEqual(shader.uniforms.uTuriWardrobeTop.value,TURI_WEEKLY_OUTFIT.top);
  assert.deepEqual(shader.uniforms.uTuriWardrobeBottom.value,TURI_WEEKLY_OUTFIT.bottom);
  assert.equal(shader.uniforms.uTuriWardrobeBlend.value,1);
  controls.set('original');
  assert.equal(shader.uniforms.uTuriWardrobeBlend.value,0);
 }finally{
  selectTuriOutfit('original');
  if(restore)Object.defineProperty(globalThis,'localStorage',restore);
  else delete globalThis.localStorage;
 }
});

test('malformed progress and receipt floods remain bounded without errors',()=>{
 const storage=memory();
 storage.setItem(ROYALE_WEEKLY_KEY,'{broken');
 assert.equal(readRoyaleWeekly(now,storage).rounds,0);
 const week=(readRoyaleWeekly(now,storage).resetAt/day)-7;
 storage.setItem(ROYALE_WEEKLY_KEY,JSON.stringify({v:1,week,rounds:999,placed:false,unlocked:false,
  receipts:Array.from({length:200},(_,i)=>'run'+i)}));
 assert.equal(readRoyaleWeekly(now,storage).rounds,2);
 assert.equal(settleRoyaleWeekly(round(),completion({remaining:3}),now,storage).updated,false);
});
