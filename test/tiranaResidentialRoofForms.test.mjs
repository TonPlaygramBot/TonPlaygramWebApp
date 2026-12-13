import test from 'node:test';
import assert from 'node:assert/strict';
import {yardRoofFor,roofGeometry} from '../webapp/src/games/tirana-environment/yardRoofs.ts';
import {roofFitting} from '../webapp/src/games/tirana-environment/yardRoofGlazing.mjs';
import {inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

const base={id:'sample',tags:{building:'yes'},h:3.2,heightSource:'unknown'};
const rectangle=[[0,0],[14,0],[14,10],[0,10]];
const house={...base,p:[[0,0],[13,0],[13,7],[8,7],[8,11],[0,11]]};
const gate=seed=>[-1,-2,15,-2,1,0,3.2,seed];

test('a recessed courtyard stays open with either winding and at both detail levels',()=>{
  const saved=structuredClone(house);
  for(const reverse of [false,true]) for(let start=0;start<6;start++) {
    const p=house.p.slice(start).concat(house.p.slice(0,start));
    if(reverse)p.reverse();
    const site=[{...house,p},21,gate(21)];
    const roof=yardRoofFor(...site);
    assert.equal(roof.style,'custom');
    assert.equal(roof.eaves.length,p.length);
    const apex=roof.ends[0];
    assert.ok(inside(apex[0],apex[2],p));
    assert.ok(apex[0]<8 && apex[2]<7);
    for(const near of [false,true]) {
      const geometry=roofGeometry([site],0,0,near);
      const {position,normal,color,uv}=geometry.attributes;
      for(const attr of [position,normal,color,uv]) {
        assert.equal(attr.count,position.count);
        assert.ok(attr.array.every(Number.isFinite));
      }
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),z=position.getZ(i);
        assert.ok(x<8.4 || z<7.4,'no tile, soffit or vent bridges the notch');
        assert.ok(position.getY(i)<=house.h+2.451);
        if(i<p.length*3)assert.ok(normal.getY(i)>.6,'each roof face points upwards');
        assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99);
      }
      if(!near)assert.equal(position.count,5*p.length*3);
      geometry.dispose();
    }
  }
  assert.deepEqual(house,saved);
});

test('irregular hips require a vetted gate and room for all slopes',()=>{
  for (const row of [undefined,gate(8),[0,0,1,1,1,0,0,7]])assert.equal(yardRoofFor(house,7,row),undefined);
  for(const patch of [
    {roofShape:'flat'}, {roofHeight:0}, {heightSource:'levels'}, {part:true}, {minHeight:4},
    {tags:{building:'yes','roof:material':'concrete'}}, {holes:[rectangle]}, {polygons:[{},{}]},
    {p:[[0,0],[12,0],[12,12],[8,12],[8,5],[4,5],[4,12],[0,12]]},
    {p:[[0,0],[13,0],[13,7],[13,7],[0,7]]}
  ])assert.equal(roofGeometry([[{...house,...patch},7,gate(7)]],0,0,true),null);
});

test('gable infill faces outward, square pavilion hips have no zero-length ridge face',()=>{
  for(const reverse of [false,true]) {
    const p=reverse?rectangle.toReversed():rectangle, b={...base,p};
    const plan=yardRoofFor(b,17,gate(17));
    assert.equal(plan.style,'gable');
    const g=roofGeometry([[b,17,gate(17)]],0,0);
    const {position,normal}=g.attributes;
    let ends=0;
    for(let i=0;i<18;i++){
      if(Math.abs(normal.getY(i))>.01)continue;
      ends++;
      assert.ok((position.getX(i)-7)*normal.getX(i)>6.9);
    }
    assert.equal(ends,6);
    g.dispose();
  }
  const square={...base,p:[[0,0],[11,0],[11,11],[0,11]]};
  assert.equal(yardRoofFor(square,7,gate(7)).style,'pyramid');
  const g=roofGeometry([[square,7,gate(7)]],0,0);
  assert.equal(g.attributes.position.count,20*3);
  g.dispose();
});

test('glazing stays on one pitch, clears the masonry and shares the near roof mesh',()=>{
  for (const seed of [17,19]) for(const p of [rectangle,rectangle.toReversed()]){
    const b={...base,p}, site=[b,seed,gate(seed)];
    const {eaves,peaks}=yardRoofFor(...site);
    const fit=roofFitting(eaves,peaks,seed,-1);
    assert.ok(fit);
    const {origin,across,up,normal,w,h,side,solar}=fit;
    assert.equal(solar,seed===19);
    if(solar)assert.ok(normal[2]>0);
    const tri=[eaves[side],eaves[(side+1)%4],peaks[side]].map(q=>[q[0],q[2]]);
    for(const u of [-w,w])for(const v of [-h,h]) {
      const pt=origin.map((d,i)=>d+across[i]*u+up[i]*v);
      assert.ok(inside(pt[0],pt[2],tri));
      const offset=pt.reduce((sum,d,i)=>sum+(d-eaves[side][i])*normal[i],0);
      assert.ok(Math.abs(offset)<1e-6);
    }
    assert.notEqual(roofFitting(eaves,peaks,seed,side)?.side,side);
    const near=roofGeometry([site],0,0,true);
    const far=roofGeometry([site],0,0);
    assert.equal(far.attributes.position.count,66);
    assert.equal(near.attributes.position.count,(164+(solar?64:16))*3);
    near.dispose();far.dispose();
  }
});
