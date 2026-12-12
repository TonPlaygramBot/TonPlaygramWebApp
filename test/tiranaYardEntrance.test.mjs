import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {hash} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {regionalWindowBayDimensions} from '../webapp/src/games/tirana-neighbourhood/wallWindows.mjs';

// Use the same TypeScript storey calculator as the street shell renderer.
const entry=new URL('../webapp/src/games/tirana-environment/yardEntrance.ts',import.meta.url);
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL===entry.href && id==='../tirana-neighbourhood/buildingAppearance')id+='.ts';
  return next(id,context);
}});
const {paintEntrance}=await import(entry.href).finally(()=>hooks.deregister());

function fixture(width=13,depth=3.8){
  const w=width/2;
  const b={id:'synthetic',tags:{building:'yes'},h:3.2,p:[[-w,depth],[w,depth],[w,depth+9],[-w,depth+9]]};
  const row=[-w-1,0,w+1,0,1.25,0,3.3,hash(b.id)];
  return {b,row};
}
function parts({row,b},near=true){
  const boxes=[];
  paintEntrance(row,b,near,(x,y,z,w,h,d,yaw,color)=>boxes.push({x,y,z,w,h,d,yaw,color}));
  return boxes;
}

test('one fair-sized landing and a covered door replace the entire middle glass bay without covering its neighbours',()=>{
  const scene=fixture(), original=structuredClone(scene);
  const {columns,glassWidth}=regionalWindowBayDimensions(13);
  assert.equal(columns,3);
  for(const near of [true,false]){
    const result=parts(scene,near);
    assert.ok(result.length>0 && result.length<=(near ? 30 : 4));
    for(const piece of result){
      assert.ok(piece.w>0 && piece.h>0 && piece.d>0);
      assert.ok(Object.values(piece).every(Number.isFinite));
      assert.ok(piece.z-piece.d/2>=.819-1e-5);
      assert.ok(piece.y+piece.h/2<=scene.b.h+.001);
    }
    const door=result.find(p=>p.h>2.25 && p.w>1.2);
    assert.ok(door && door.w>glassWidth+.27);
    assert.ok(door.y-door.h/2<.725 && door.y+door.h/2>2.375);
    assert.ok(door.z-door.d/2<3.8-.055);
    const slabs=result.filter(p=>p.h===.056);
    assert.ok(slabs.length>=1);
    const end=Math.max(...slabs.map(p=>p.z+p.d/2));
    assert.ok(end>3.8-.7 && end<3.8);
    if(near){
      const sills=result.filter(p=>Math.abs(p.w-glassWidth-.253)<.001);
      assert.equal(sills.length,2);
      for(const p of sills)assert.ok(Math.abs(Math.abs(p.x)-13/columns)<1e-5);
    }
  }
  assert.deepEqual(scene,original);
});

test('even bays retain both windows and a narrow centre door on either winding and a rotated street',()=>{
  const scene=fixture(9,1.55);
  const result=parts(scene), frame=result.find(p=>p.h>2.2 && p.w>1);
  assert.equal(frame.w,1.41);
  const rotate=([x,z])=>[z+32,15-x];
  scene.b.p=scene.b.p.map(rotate).reverse();
  scene.row.splice(0,4,...rotate(scene.row.slice(0,2)),...rotate(scene.row.slice(2,4)));
  const turned=parts(scene);
  assert.equal(turned.length,result.length);
  for(const [i,{x,z}] of result.entries()){
    const [a,b]=rotate([x,z]);
    assert.ok(Math.hypot(a-turned[i].x,b-turned[i].z)<1e-5);
  }
});

test('return walls, mismatched hashes, other facade owners and uncertain projections add nothing',()=>{
  for(const mutate of [
    ({row})=>row[6]=0, ({row})=>row[7]++, ({b})=>b.name='Library',
    ({b})=>b.special='museum', ({b})=>b.tags.shop='bakery',
    ({b})=>b.tags.building='villa', ({b})=>b.tags.building='apartments',
    ({b})=>b.part=true, ({b})=>b.minHeight=1,
    ({b})=>b.p[0][1]-=2, ({b})=>b.p.forEach(p=>p[0]+=1.7),
    ({b})=>b.p.forEach(p=>p[1]+=3), ({b})=>b.p.forEach(p=>p[1]-=3),
    scene=>scene.b=undefined
  ]){
    const scene=fixture();
    mutate(scene);
    assert.deepEqual(parts(scene),[]);
    assert.deepEqual(parts(scene,false),[]);
  }
});
