import assert from 'node:assert/strict';
import {test} from 'node:test';
import {insideRing} from '../tirana-environment/surfaceCore.mjs';
import {SKENDERBEJ_GREEN_RINGS} from '../tirana-environment/skenderbejGardenData.mjs';
import {pavementHeight} from './shared/streetLayout.mjs';
import {WORLD} from './shared/world.mjs';
import {recordedStreetClip} from './recordedStreetAudio.mjs';
import {recordedFootstepSurface} from './recordedFootstepSurface.mjs';

test('the mapped hard center of Skanderbeg Square uses the existing stone bank, despite terrain-height fallback',()=>{
  const point=[0,0];
  assert.equal(pavementHeight(...point),.08);
  assert.ok(WORLD.areas.some(ring=>insideRing(point,ring)));
  assert.equal(recordedStreetClip(recordedFootstepSurface(...point,0),0).bank,'stone');
  assert.equal(recordedFootstepSurface(...point,.35),'step-wet');
  assert.equal(recordedStreetClip(recordedFootstepSurface(...point,.35),0).bank,'stone');
});

test('mapped grass inside the square stays soft in dry and wet weather',()=>{
  const point=[-6.945,36.0208];
  assert.ok(WORLD.areas.some(ring=>insideRing(point,ring)));
  assert.ok(SKENDERBEJ_GREEN_RINGS.some(([,ring])=>insideRing(point,ring)));
  for(const rain of [0,.9]) assert.equal(recordedFootstepSurface(...point,rain),'step-soft');
});

test('a raised or road-level paved point and ordinary outside ground retain their old banks',()=>{
  const road=WORLD.roads.find(r=>r.name==='Bulevardi Dëshmorët e Kombit');
  assert.ok(road);
  const point=road.a.map((a,i)=>(a+road.b[i])*.5);
  assert.ok(pavementHeight(...point)>.08);
  assert.equal(recordedFootstepSurface(...point,0),'step-paved');
  assert.equal(recordedFootstepSurface(...point,.9),'step-wet');
  assert.equal(recordedFootstepSurface(-9000,-9000,0),'step-soft');
});
