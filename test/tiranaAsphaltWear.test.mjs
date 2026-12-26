import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from '../webapp/node_modules/esbuild/lib/main.js';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {streetWearBands} from '../webapp/src/games/tirana-environment/asphaltWear.mjs';
import {streetSurfaceStyle} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';

const strip={a:[1537.5,443.47],b:[1542.28,440.07],w:6.2,name:'Rruga Todi Shkurti',tags:{lanes:'2',surface:'asphalt'}};
const bands=road=>streetWearBands(road,streetSurfaceStyle(road));
test('archived widths and source tags select polish without overriding surface exclusions',()=>{
 assert.equal(bands(strip),2);
 assert.equal(bands({...strip,tags:{surface:'asphalt',lanes:'1'}}),7);
 assert.equal(bands({...strip,tags:{surface:'asphalt',lanes:'4'}}),0);
 assert.equal(bands({name:'Bulevardi Dëshmorët e Kombit',w:9.3}),3);
 assert.equal(bands({w:9.3}),0);
 assert.equal(bands({...strip,w:Infinity}),0);
 for(const k of ['cycle','walk','bridge','tunnel','layer'])assert.equal(bands({...strip,[k]:true}),0,k);
 for(const surface of ['concrete','sett','unpaved','paving_stones','compacted','dirt','gravel',undefined]){
  assert.equal(bands({...strip,tags:{surface,lanes:'2'}}),0,surface);
 }
});

const games=new URL('../webapp/src/games/',import.meta.url);
const code=await build({stdin:{contents:`
 export * from './kartroyale/RaceSurface.ts';
 export {attachRaceRainRoad} from './kartroyale/RaceRainRoad.ts';`,
 resolveDir:games.pathname},bundle:true,write:false,format:'esm',platform:'node',
 plugins:[{name:'three',setup(b){
  b.onResolve({filter:/^three$/},()=>({path:new URL('../../node_modules/three/build/three.module.js',games).href,external:true}));
 }}]});
const {createRaceSurfaceGeometry,applyRaceAsphalt,attachRaceRainRoad}=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].text).toString('base64'));
const track={width:6.2,points:[{x:0,z:0},{x:0,z:30,width:9.3},{x:48,z:30},{x:48,z:0}]};
test('race wear follows both mitered edges and closes over the first point, preserving hillside and dirt routes',()=>{
 const geo=createRaceSurfaceGeometry(track);
 try{
  assert.deepEqual([...geo.attributes.raceWear.array],[-1,2,1,2,-1,3,1,3,-1,2,1,2,-1,2,1,2,-1,2,1,2]);
  for(const route of [{...track,surface:'dirt'},{...track,surface:'gravel'},{...track,terrainMode:'regional'}]){
   const other=createRaceSurfaceGeometry(route);
   assert.equal(other.attributes.raceWear,undefined);
   assert.deepEqual(other.attributes.uv.array,geo.attributes.uv.array);
   assert.deepEqual(other.index.array,geo.index.array);
   other.dispose();
  }
 }finally{geo.dispose();}
});
test('the asphalt finish preserves the race rain shader, live clock and roughness mask',()=>{
 const compile=rain=>{
  const material=new T.MeshStandardMaterial();
  const weather=rain?attachRaceRainRoad(material):null;
  applyRaceAsphalt(track,material);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  weather?.update(3,true);
  const key=material.customProgramCacheKey();
  material.dispose();
  return {...shader,key};
 };
 const dry=compile(false),wet=compile(true);
 assert.notEqual(dry.key,wet.key);
 assert.equal(dry.uniforms.rrWetRoadTime,undefined);
 assert.equal(wet.uniforms.rrWetRoadTime.value,3);
 for(const program of [dry,wet]){
  assert.match(program.vertexShader,/attribute vec2 raceWear;/);
  assert.match(program.fragmentShader,/vec2 trafficWear=tiranaAsphaltWear/);
  assert.match(program.fragmentShader,/raceSediment=fade\*tiranaAsphaltShoulder\(vRaceAsphalt.xy/);
  assert.match(program.fragmentShader,/dot\(sampledDiffuseColor.rgb,/);
  assert.equal(program.fragmentShader.match(/texture2D\(\s*map,/g)?.length,1);
  assert.match(program.fragmentShader,/dFdx\(vRaceAsphalt.xyz\)[\s\S]*if\(abs\(vRaceAsphalt.z\)>\.70\)/);
  // Check the composed shader against the installed Three.js chunks.
  // The dry relief is evaluated once, even on a wet racing ribbon.
  assert.equal(program.fragmentShader.split('normalScale + asphaltTilt').length,2);
  assert.match(program.fragmentShader,/tiranaAsphaltWear\(vRaceAsphalt.xy,.*vRaceAsphalt.w,asphaltTilt\)/);
  assert.match(program.fragmentShader,/roughnessFactor=max\(roughnessFactor,roughness\*/);
  for(const uv of ['vMapUv','vNormalMapUv','vRoughnessMapUv']){
   assert.ok(program.fragmentShader.includes(uv+'+asphaltOffset'));
  }
 }
 assert.match(wet.fragmentShader,/normalScale \+ asphaltTilt[\s\S]*rrWaterNormal/);
 assert.match(wet.fragmentShader,/roughnessFactor=max[\s\S]*roughnessFactor=mix\(.*rrWater\)/);
 assert.match(wet.fragmentShader,/roughnessFactor\*=trafficWear.y;[\s\S]*roughnessFactor=mix\(.*rrWater\)/);
 assert.match(wet.fragmentShader,/roughness\*\.14\*raceSediment[\s\S]*roughnessFactor=mix\(.*rrWater\)/);
});

test('the shoulder material leaves unpaved and regional courses alone',()=>{
 for(const route of [{...track,surface:'dirt'},{...track,surface:'gravel'},{...track,terrainMode:'regional'}]){
  const material=new T.MeshStandardMaterial();
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  applyRaceAsphalt(route,material);
  assert.equal(material.onBeforeCompile,compile);
  assert.equal(material.customProgramCacheKey(),key);
  material.dispose();
 }
});
