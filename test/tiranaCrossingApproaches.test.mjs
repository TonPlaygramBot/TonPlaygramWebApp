import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nodeZebras,touchesCrossing} from '../webapp/src/games/tirana-street-detail/nodeZebras.mjs';
import {roadBands} from '../webapp/src/games/tirana-street-detail/roadBands.mjs';
import {PAINTED_CROSSINGS} from '../webapp/src/games/tirana-street-detail/nodeZebraData.mjs';
import {ROAD_BANDS} from '../webapp/src/games/tirana-street-detail/roadBandData.mjs';

const origin=[41.3275,19.8188],clear=()=>false;
const arm=(x,z)=>({a:[1,1],b:[x,z],w:6.2,nodeA:'test',name:'Street',tags:{surface:'asphalt'}});
const roads=[arm(-9,-9),arm(11,11)];
function paired(overrides={}){
 const {near=()=>roads,exclude=clear,paint=[]}=overrides;
 return nodeZebras(origin,near,clear,clear,exclude,paint,[['test',1,1,'Street','lowered']],true);
}
function bands(kind,overrides={}){
 const {near=()=>roads,occupied=clear,zones=[],arrows=[]}=overrides;
 return roadBands(origin,near,occupied,zones,arrows,[['test',1,1,kind]]);
}

test('exact source categories keep unclassified markings separate from zebra and calming tags',()=>{
 assert.equal(PAINTED_CROSSINGS.length,270);
 assert.equal(ROAD_BANDS.filter(p=>p[3]==='bump').length,44);
 assert.equal(ROAD_BANDS.filter(p=>p[3]==='rumble_strip').length,14);
 assert.equal(new Set([...ROAD_BANDS,...PAINTED_CROSSINGS].map(r=>r[0])).size,328);
});

test('matching road arms define equal transverse lines, with the middle free and both verge gaps reserved',()=>{
 const {zones,bars,ends}=paired();
 assert.equal(zones[0].kerb,'lowered');
 assert.equal(bars.length,2);
 for(const bar of bars){
  assert.equal(bar.kind,'marked-walk');
  assert.equal(bar.reserved,zones[0]);
  assert.ok(Math.abs(Math.cos(bar.yaw)+Math.sin(-bar.yaw))<1e-8);
  assert.ok(touchesCrossing(zones[0],bar,0));
  assert.ok(!touchesCrossing({...zones[0],half:1},bar,0));
  assert.ok(bar.w<roads[0].w);
 }
 for(const r of roads)assert.ok(ends.get(r)[0]>zones[0].half);
 assert.deepEqual(paired({exclude:(x,z)=>x>1}).bars,[]);
 assert.deepEqual(paired({paint:[bars[0]]}).bars,[]);
});

test('reject side streets, missing or foreign node IDs, split direction and excluded surfaces',()=>{
 for(const patch of [
  {bridge:true},{walk:true},{cycle:true},{layer:1},{name:'Other'},
  {access:'private'},{w:6},{tags:{surface:'gravel'}},{b:[4,4]},{nodeA:'not-it'}
 ]){
  const near=()=>[{...roads[0],...patch},roads[1]];
  assert.deepEqual(paired({near}).bars,[]);
  assert.deepEqual(bands('bump',{near}),[]);
 }
 const near=()=>[...roads,arm(1,11)];
 assert.deepEqual(paired({near}).bars,[]);
 assert.deepEqual(bands('rumble_strip',{near}),[]);
});

test('a control, building, conflicting directional arrow or crossing suppresses the whole band',()=>{
 const [bump]=bands('bump'),[strip]=bands('rumble_strip');
 assert.equal(bump.kind,'road-bump');
 assert.equal(strip.kind,'rumble-strip');
 assert.ok(strip.d>bump.d&&strip.w===bump.w);
 for(const kind of ['bump','rumble_strip']){
  assert.deepEqual(bands(kind,{occupied:()=>true}),[]);
  assert.deepEqual(bands(kind,{zones:paired().zones}),[]);
  assert.deepEqual(bands(kind,{arrows:[{x:1,z:1}]}),[]);
  assert.deepEqual(bands(kind,{near:()=>roads.map(r=>({...r,nodeA:undefined}))}),[]);
 }
 assert.deepEqual(bands('table'),[]);
});
