import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gameAudioLayers} from './gameAudioLayers.mjs';
import {cityMixClip} from './cityMixAudio.mjs';
test('only local shot gets a delayed quieter metal cue; no duplicate launch or reload',()=>{
  assert.equal(gameAudioLayers('shot').length,1);
  const [shot,metal]=gameAudioLayers('shot',undefined,true);
  assert.ok(metal.level<shot.level && metal.offset>0);
  assert.deepEqual(gameAudioLayers('launch'),[]);
  assert.deepEqual(gameAudioLayers('reload'),[]);
});
test('surface textures differ; actors do not produce impact Foley',()=>{
  const surfaces=['vehicle','building','ground'].map(s=>gameAudioLayers('hit',s)[0]);
  assert.equal(new Set(surfaces.map(s=>s.cutoff)).size,3);
  assert.deepEqual(gameAudioLayers('hit','actor'),[]);
  assert.equal(gameAudioLayers('fracture')[0].cue,'contact-glass');
});
test('blast and vehicle featured debris differ; every cue uses existing bounded bank slots',()=>{
  assert.notDeepEqual(gameAudioLayers('blast')[1],gameAudioLayers('vehicle-explosion')[1]);
  for(const mix of [gameAudioLayers('shot','',true),gameAudioLayers('hit','vehicle'),gameAudioLayers('hit','ground'),gameAudioLayers('hit','building'),gameAudioLayers('vehicle-explosion'),gameAudioLayers('blast'),gameAudioLayers('fracture')]){
    assert.ok(mix.length<=2);
    for(const cue of mix){
      const clip=cityMixClip(cue.cue,0);
      assert.ok(clip && (cue.duration??clip.duration)<=clip.duration);
      assert.ok(cue.level>0 && cue.level<=1 && (cue.rate??1)>=.65 && (cue.rate??1)<=1.4);
    }
  }
});
