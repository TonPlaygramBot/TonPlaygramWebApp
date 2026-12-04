import test from 'node:test';
import assert from 'node:assert/strict';
import {SE_BENCH_STYLES,SE_BENCH_PALETTE,SE_BENCH_BUDGET,southEastBenchParts,southEastBenchStyle,southEastBenchVariant} from '../webapp/src/games/tirana-neighbourhood/southEastBenchArt.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {clearStreetPoint as clearNovemberPoint} from '../webapp/src/games/tiranastreets-november/shared/streetSafety.mjs';
import {makeTrack,TRACKS} from '../webapp/src/games/kartroyale/simulation.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

test('distinct original proper-scale variants have finite, bounded parts and budget',()=>{
 for(const s of SE_BENCH_STYLES) {
  const p=southEastBenchParts(s);
  assert.ok(p.length*12<=216);
  assert.ok(southEastBenchParts(s,true).length*12<=48);
  assert.ok(p.every(a=>Number.isInteger(SE_BENCH_PALETTE[a.material])));
  assert.ok(p.every(a=>[a.x,a.y,a.z,a.width,a.height,a.depth].every(Number.isFinite)));
  assert.ok(p.every(a=>Math.hypot(Math.abs(a.x)+a.width/2,Math.abs(a.z)+a.depth/2)<1.1));
  assert.ok(p.every(a=>a.y-a.height/2>=-1e-10&&a.y+a.height/2<1));
  assert.equal(p.some(a=>a.y>.5),s.endsWith('-backed'));
 }
 assert.deepEqual(southEastBenchParts('stock'),[]);
 assert.equal(SE_BENCH_BUDGET.materialCount,1);
 assert.equal(SE_BENCH_BUDGET.maxBatches,SE_BENCH_STYLES.length);
});
test('canonical retained node tags select only SE variants without changing locations',()=>{
 const e=NEIGHBOURHOOD.places.filter(p=>southEastBenchStyle(p));
 assert.equal(new Set(e.map(p=>p.id)).size,e.length);
 assert.equal(e.length,100);
 assert.ok(e.every(p=>p.id.startsWith('node/')&&p.point[0]>=700&&p.point[1]>=400));
 assert.equal(southEastBenchStyle({point:[699,401],tags:{amenity:'bench',material:'wood',backrest:'yes'}}),null);
 assert.equal(southEastBenchStyle({point:[701,401],tags:{amenity:'bench',material:'wood',backrest:'yes',access:'private'}}),null);
 assert.equal(southEastBenchStyle({point:[701,401],tags:{amenity:'bench',material:'wood'}}),null);
 assert.equal(southEastBenchStyle({point:[701,401],tags:{amenity:'bench',material:'concrete',backrest:'no'}}),null);
 assert.equal(southEastBenchStyle({point:[701,401],tags:{amenity:'bench',backrest:'maybe'}}),null);
});
test('mapped style subset can retain both games’ street guards without relocating benches',()=>{
 const candidates=NEIGHBOURHOOD.places.filter(p=>southEastBenchStyle(p));
 const selected=candidates.filter(({point:[x,z]})=>clearStreetPoint({x,z},1.1)&&clearNovemberPoint({x,z},1.1));
 assert.equal(selected.length,75);
 assert.equal(TRACKS.length,20);
 const ribbons=TRACKS.map(({id})=>ribbonExclusion(makeTrack(id)));
 const safe=selected.filter(p=>southEastBenchVariant(p,(x,z,pad)=>ribbons.every(blocked=>!blocked(x,z,pad))));
 assert.equal(safe.length,75);
 const p=safe[0];
 assert.equal(southEastBenchVariant(p),null);
 assert.equal(southEastBenchVariant(p,()=>false),null);
 assert.equal(southEastBenchVariant(p,()=>true),southEastBenchStyle(p));
 console.log(JSON.stringify({styleCandidates:candidates.length,clearAgainstBothGames:selected.length,clearAllRibbons:safe.length,byStyle:Object.fromEntries(SE_BENCH_STYLES.map(s=>[s,selected.filter(p=>southEastBenchStyle(p)===s).length]))}));
});
