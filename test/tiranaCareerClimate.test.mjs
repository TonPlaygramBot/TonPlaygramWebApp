import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {environmentAt} from '../webapp/src/games/tirana-environment/weatherCore.mjs';
import {careerClimate,skyWeights} from '../webapp/src/games/tirana-environment/careerClimate.mjs';
import {urbanLightLevel} from '../webapp/src/games/tirana-environment/urbanLightingCore.mjs';

const sample=(seed,time,reduced=false)=>careerClimate(seed,time,Object.freeze(environmentAt(seed,time)),reduced);

test('HDR bake is complete, varied and smoothly blended without boosting ambient energy',()=>{
  const atlas=readFileSync(new URL('../webapp/src/games/tirana-environment/careerSkies.bin',import.meta.url));
  assert.equal(atlas.length,256*64*4);
  for(let channel=0;channel<4;channel++){
    const log=atlas.filter((_,i)=>i%4===channel);
    assert.ok(Math.max(...log)-Math.min(...log)>15);
  }
  for(let t=0;t<=100;t++){
    const weights=skyWeights(t/100,1-t/100);
    assert.ok(weights.every(w=>w>=0 && w<=1));
    assert.ok(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-10);
  }
});

test('rain can turn to snow, hail is a short burst during a storm and wind rises with gusts',()=>{
  const winter=sample(301,72);
  assert.ok(winter.snow>.9 && winter.rain<.1);
  assert.equal(winter.hail,0);
  const summer=sample(24,198);
  assert.ok(summer.hail>.82 && summer.rain>.9);
  assert.equal(sample(24,238).hail,0);
  const gust=sample(24,94.9), base=environmentAt(24,94.9);
  assert.ok(Math.hypot(gust.windX,gust.windZ)>Math.hypot(base.windX,base.windZ));
  assert.ok(gust.fog>base.fog);
  for(const seed of [1,5,6,24,301])for(let t=0;t<7200;t+=7){
    const p=sample(seed,t);
    assert.ok(Math.abs(p.snow+p.rain-environmentAt(seed,t).rain)<1e-7);
    assert.ok(p.hail<=p.rain && p.storm<=p.rain);
    if(!p.rain)assert.equal(p.flash+p.hail+p.gust,0);
  }
});

test('flash uses the simulation clock at 30, 60 and 120 Hz and respects reduced motion',()=>{
  const p=sample(24,94.9);
  assert.ok(p.flash>.75);
  assert.equal(sample(24,94.9,true).flash,0);
  assert.equal(sample(24,95.91).flash,0);
  for(const hz of [30,60,120]){
    for(let i=0;i<hz;i++)sample(24,93.9+i/hz);
    assert.deepEqual(sample(24,Math.round(94.9*hz)/hz),p);
  }
});

test('street lamps fade in at dusk before business and apartment schedules change',()=>{
  const dusk=sample(96,72);
  assert.ok(urbanLightLevel(dusk)>urbanLightLevel(environmentAt(96,72)));
  for(const kind of ['business','apartment'])assert.equal(urbanLightLevel(dusk,kind),urbanLightLevel(environmentAt(96,72),kind));
  assert.equal(urbanLightLevel(sample(6,72)),0);
  assert.equal(urbanLightLevel(sample(1,72)),1);
});
