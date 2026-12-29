import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {CLEAR_URBAN_DAY,URBAN_ASPHALT,URBAN_GLAZING,urbanDaylight} from '../webapp/src/games/tirana-environment/urbanDaylight.mjs';
import {URBAN_NIGHT_LAMPS as lamps} from '../webapp/src/games/tirana-environment/urbanLightingCore.mjs';
import {environmentAt} from '../webapp/src/games/tirana-environment/weatherCore.mjs';

test('clear streets retain directional light; overcast trades direct response for diffuse light',()=>{
  const clear=urbanDaylight(CLEAR_URBAN_DAY), cloudy=urbanDaylight({...CLEAR_URBAN_DAY,cloud:.9});
  assert.ok(clear.direct > 2*clear.skyFill);
  assert.ok(cloudy.skyFill > clear.skyFill && cloudy.direct < clear.direct);
  assert.ok(clear.environment < 1);
});
test('real weather inputs remain finite and bounded across the day/night transition',()=>{
  for(let t=0;t<4320;t+=15){
    const light=urbanDaylight(environmentAt(412,t));
    assert.ok(light.skyFill>=.42&&light.skyFill<=1.77);
    assert.ok(light.direct>=.08&&light.direct<=3.21);
    assert.ok(light.exposure>=.96&&light.exposure<=1.11);
  }
  const night=urbanDaylight({daylight:0,cloud:.5,golden:0,night:1});
  assert.ok(night.skyFill>=.4&&night.direct<.1&&night.exposure>1);
  assert.ok(Object.values(urbanDaylight({cloud:NaN,daylight:Infinity})).every(Number.isFinite));
});
test('city glazing and asphalt are dielectric; the two active routes reuse the controls and existing PBR channels',()=>{
  assert.equal(URBAN_ASPHALT.metalness,0);
  assert.equal(URBAN_GLAZING.metalness,0);
  assert.ok(URBAN_GLAZING.roughness<URBAN_ASPHALT.roughness);
  const read=p=>readFileSync(new URL('../webapp/src/games/'+p,import.meta.url),'utf8');
  const racing=read('kartroyale/renderer.ts'), streets=read('tiranastreets-november/cityBaseRenderer.ts');
  assert.match(racing,/urbanDaylight\(CLEAR_URBAN_DAY\)/);
  assert.match(racing,/normalMap:this\.roadMaps\[1\],roughnessMap:this\.roadMaps\[2\]/);
  assert.match(read('tirana-neighbourhood/UrbanRoadCells.ts'),/\.normalScale\.setScalar\(URBAN_ASPHALT\.normalStrength\)/);
  assert.match(streets,/new CinematicAtmosphere/);
  assert.match(read('tirana-environment/CinematicAtmosphere.ts'),/urbanDaylight\(p\)/);
});

 test('night improves fill and local reach without lifting daytime or adding street emitters',()=>{
  assert.deepEqual(urbanDaylight(CLEAR_URBAN_DAY),{skyFill:1.292,direct:.08+3.12*(1-.1*.82),exposure:.96,environment:.54});
  const night=urbanDaylight({daylight:0,cloud:.3,golden:0,night:1});
  assert.ok(night.skyFill>=.86 && night.environment>=.38 && night.direct===.08);
  assert.ok(lamps.streetRange>24 && lamps.shopRange>9);
  const setup=readFileSync(new URL('../webapp/src/games/tirana-environment/UrbanLighting.ts',import.meta.url),'utf8');
  assert.match(setup,/length:8/);assert.match(setup,/length:2/);assert.match(setup,/battery\?2:8/);
 });

test('race fallback images match the city asphalt scans shared on the primary path',()=>{
  for(const channel of ['diff','nor_gl','rough']){
    const scan=folder=>readFileSync(new URL('../webapp/public/assets/'+folder+'/asphalt-'+channel+'.jpg',import.meta.url));
    assert.ok(scan('tirana-streets').equals(scan('kart-royale')),channel);
  }
});
