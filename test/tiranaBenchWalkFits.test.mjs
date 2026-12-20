import test from 'node:test';
import assert from 'node:assert/strict';
import {benchBody,benchCorridors} from '../webapp/scripts/tirana/benchWalkClearance.mjs';

const path={a:[-8,0],b:[8,0],w:2.4,walk:true,highway:'footway'};
const seat=(z=.2,yaw=0)=>benchBody([1,0,z,yaw,165,0]);
function fit(roads,p=seat(),source=[p.x,p.z],block=()=>false){
  const {conflicts,move}=benchCorridors(roads);
  return move(p,source,conflicts(p),block);
}

test('only the occupied centre of an at-grade path moves a bench, within the same verge',()=>{
  const right=fit([path]),left=fit([path],seat(-.2));
  assert.equal(right.x,0);
  assert.equal(right.z,.95);
  assert.equal(left.z,-right.z);
  assert.equal(benchCorridors([path]).conflicts(right).length,0);
  assert.equal(fit([path],seat(1)),undefined);
  assert.equal(fit([path],seat(0)),undefined);
  assert.equal(fit([path],seat(),[0,-1.4]),undefined);
  assert.equal(fit([path],seat(),[0,0],()=>true),undefined);
  for(const delta of [{tunnel:true},{layer:1},{bridge:true},{access:'private'},{highway:'pedestrian'},{cycle:true}]){
    assert.equal(fit([{...path,...delta}]),undefined);
  }
});

test('all supports must stay on paving and the rotated seat cannot enter another corridor',()=>{
  assert.equal(fit([{...path,w:1.8}]),undefined);
  const turned=seat(.8,Math.PI/2);
  assert.equal(benchCorridors([path]).conflicts(turned).length,1);
  assert.equal(fit([path],turned),undefined);
  assert.equal(fit([path,{...path,a:[-8,1.6],b:[8,1.6]}]),undefined);
  const angle=Math.PI/4;
  const diagonal={...path,a:[-8,8],b:[8,-8]};
  const bench={...seat(.1,angle),x:.1};
  const result=fit([diagonal],bench);
  assert.ok(result.x>.66&&result.x===result.z);
  assert.equal(result.yaw,angle);
});

test('honour attached sidewalk side, orientation and the complete 1.2 m inner strip',()=>{
  const road={a:path.a,b:path.b,w:6,highway:'residential',tags:{surface:'asphalt',sidewalk:'right'}};
  const moved=fit([road],seat(3.5));
  assert.ok(moved.z-.335>3.02+1.2);
  assert.ok(moved.z+.27<3+1.9);
  assert.equal(fit([road],seat(-3.5)),undefined);
  assert.equal(fit([{...road,a:road.b,b:road.a}],seat(3.5)),undefined);
  assert.equal(fit([road],seat(3.5,Math.PI/4)),undefined);
});

test('both games keep every mapped seat and all Rinia pads, with no new corridor hits',async t=>{
  const {WORLD}=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  const {BENCH_INPUT,BENCHES}=await import('../webapp/src/games/tirana-neighbourhood/benchSites.mjs');
  const {BENCH_WALK_FITS}=await import('../webapp/src/games/tirana-neighbourhood/benchWalkData.mjs');
  const {RINIA_SEATS}=await import('../webapp/src/games/tirana-environment/riniaGardens.mjs');
  const {NEIGHBOURHOOD}=await import('../webapp/src/games/tirana-neighbourhood/data.mjs');
  const source=new Map(NEIGHBOURHOOD.places.filter(p=>p.point&&p.tags.amenity==='bench')
    .map(p=>[Number(p.id.split('/')[1]),p.point]));
  const {conflicts}=benchCorridors(WORLD.roads);
  const result={path:0,sidewalk:0};
  assert.equal(BENCH_INPUT.length,BENCHES.length);
  for(const [i,row] of BENCHES.entries()){
    const old=BENCH_INPUT[i];
    if(old===row)continue;
    const [id,x,z]=row;
    const prev=conflicts(benchBody(old));
    assert.ok(prev.length,id+' did not need moving');
    assert.deepEqual(conflicts(benchBody(row)),[],id+' blocks a corridor');
    assert.equal(id,old[0]);
    assert.deepEqual(row.slice(3,6),old.slice(3,6));
    assert.ok(!RINIA_SEATS.some(([n])=>n===id));
    const [u,v]=source.get(id);
    assert.ok(Math.hypot(x-u,z-v)<=2.01);
    assert.ok(Math.hypot(x-old[1],z-old[2])<=1.25);
    result[prev.some(a=>a.foot)?'path':'sidewalk']++;
  }
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.path+result.sidewalk,BENCH_WALK_FITS.length);
  assert.ok(result.path>=50&&result.sidewalk>=70);
});
