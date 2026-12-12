import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {hash} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {appendWindowFront} from '../webapp/src/games/tirana-environment/yardScreens.ts';
import {createYardGarden} from '../webapp/src/games/tirana-environment/yardGarden.ts';
import {roofGeometry} from '../webapp/src/games/tirana-environment/yardRoofs.ts';

const entry=new URL('../webapp/src/games/tirana-environment/yardEntrance.ts',import.meta.url);
const hooks=registerHooks({resolve(id,context,next){
  if(context.parentURL===entry.href && id==='../tirana-neighbourhood/buildingAppearance')id+='.ts';
  return next(id,context);
}});
const {paintEntrance}=await import(entry.href).finally(()=>hooks.deregister());

function plot(id='1307735118'){
  const house={id,h:3.2,heightSource:'unknown',tags:{building:'yes'},
    p:[[-6.5,3.8],[6.5,3.8],[6.5,12.8],[-6.5,12.8]]};
  return {house,row:[-7.5,0,7.5,0,1.3,0,3.3,hash(id)]};
}
function details({house,row},x0=0,z0=0){
  const f=paintEntrance(row,house,true,()=>{});
  assert.ok(f);
  const p=[],c=[];
  const trim=appendWindowFront(f,x0,z0,p,c);
  return {f,p,c,trim};
}

test('fitted shades respect both windows, the gate, colour format and near cell budget',()=>{
  for(const [id,kind] of [['1307735118','awning'],['484750489','shutters'],['473973376','roller']]){
    const scene=plot(id);
    const original=structuredClone(scene);
    const {f,p,c,trim}=details(scene);
    assert.equal(trim,kind);
    assert.ok(p.length>0 && p.length<=144*9);
    assert.equal(c.length,p.length);
    assert.ok(c.every(n=>Number.isInteger(n)&&n>=0&&n<=255));
    let left=0,right=0;
    for(let i=0;i<p.length;i+=3){
      const x=p[i], y=p[i+1], z=p[i+2];
      assert.ok(Math.abs(x)<f.length/2 && z>1.09 && z<3.8);
      if(y<2.4)assert.ok(Math.abs(x)>f.landing/2);
      if(x<f.x)left++;
      if(x>f.x)right++;
    }
    assert.ok(left>0 && right>0);
    const geometry=createYardGarden([],0,0,p,c);
    assert.equal(geometry.attributes.position.count,p.length/3);
    assert.ok(geometry.attributes.color.normalized);
    const n=geometry.attributes.normal;
    for(let i=0;i<n.count;i++)assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.99);
    geometry.dispose();
    assert.deepEqual(details(scene),{f,p,c,trim});
    assert.deepEqual(scene,original);
  }
});

test('rotated, reversed shells stay aligned and far, commercial and authored fronts opt out',()=>{
  const scene=plot();
  const before=details(scene);
  const turn=([x,z])=>[z+32,15-x];
  const {house,row}=scene;
  house.p=house.p.map(turn).reverse();
  row.splice(0,4,...turn(row.slice(0,2)),...turn(row.slice(2,4)));
  const after=details(scene,32,15);
  assert.deepEqual(after.c,before.c);
  for(let i=0;i<after.p.length;i+=3){
    assert.ok(Math.hypot(after.p[i]-before.p[i+2],after.p[i+2]+before.p[i])<1e-5);
  }
  assert.equal(paintEntrance(row,house,false,()=>{}),undefined);
  assert.equal(paintEntrance(row,{...house,special:'landmark'},true,()=>{}),undefined);
  house.tags.shop='bakery';
  assert.equal(paintEntrance(row,house,true,()=>{}),undefined);
});

test('near barrel tile caps use the original eaves and stop at the roof height limit',()=>{
  const {house}=plot();
  for(const reverse of [false,true]){
    if(reverse)house.p.reverse();
    const original=structuredClone(house);
    const far=roofGeometry([[house,7]],0,0);
    const near=roofGeometry([[house,7]],0,0,true);
    const {position,normal,uv}=near.attributes;
    assert.equal(far.attributes.position.count,66);
    assert.equal(position.count,66+60);
    assert.equal(uv.count,position.count);
    const eaves=far.attributes.position.getY(0);
    for(let i=18;i<78;i++){
      assert.ok(normal.getY(i)>.3);
      assert.ok(Math.abs(position.getX(i))<=6.72);
      assert.ok(position.getZ(i)>=3.58 && position.getZ(i)<=13.02);
      assert.ok(position.getY(i)<=eaves+2.091);
    }
    assert.deepEqual(house,original);
    near.dispose();
    far.dispose();
  }
  house.tags['roof:shape']='flat';
  assert.equal(roofGeometry([[house,7]],0,0,true),null);
});
