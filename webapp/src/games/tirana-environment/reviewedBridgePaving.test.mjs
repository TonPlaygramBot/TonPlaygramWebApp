import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {roadRing,signedArea} from './roadSurfaceCore.mjs';
import {reviewedBridgePavingFor} from './reviewedBridgePaving.mjs';

const bridges=WORLD.roads.filter(r=>r.bridge&&!r.tunnel);
const byId=id=>bridges.find(r=>r.id===id);
const path=byId('1244237890:0'),road=byId('725394223:0');
const area=polys=>polys.reduce((sum,[ring])=>sum+Math.abs(signedArea(ring)),0);

test('reviewed sidewalk cuts preserve the outer edge and all paving outside the 4 mm clearance',()=>{
  const cut=reviewedBridgePavingFor(WORLD.roads,true);
  const reviewed=bridges.filter(cut);
  assert.equal(reviewed.length,8);
  const streets=bridges.filter(r=>!r.walk&&Number(r.layer)===1).map(r=>[roadRing(r)]);
  let before=0,removed=0;
  for(const p of reviewed){
    const old=[roadRing(p)],after=clipping.difference(old,...cut(p).map(m=>[m]));
    const loss=area([old])-area(after);
    const overlap=streets.reduce((sum,s)=>{
      assert.deepEqual(clipping.intersection(after,s),[],p.id+' clearance');
      return sum+area(clipping.intersection(old,s));
    },0);
    const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],len=Math.hypot(dx,dz);
    const side=([x,z])=>((x-p.a[0])*dz-(z-p.a[1])*dx)/len;
    const sign=Math.sign(side(cut(p)[0][0])),outer=-sign*p.w/2;
    assert.equal(after.length,1);
    assert.equal(after[0].length,1);
    assert.ok(after[0][0].every(q=>Math.abs(side(q)-outer)<p.w+.00001));
    for(const q of old[0].filter(q=>Math.abs(side(q)-outer)<1e-6))
      assert.ok(after[0][0].some(v=>Math.hypot(v[0]-q[0],v[1]-q[1])<1e-6),p.id+' outer edge');
    const width=p.w/2+Math.min(...after[0][0].filter(q=>Math.abs(side(q)-outer)>1e-6).map(q=>sign*side(q)));
    assert.ok(width>1.4,p.id+' walk width');
    assert.ok(loss>0&&loss<overlap+.005*len+.01,p.id+' no full-length narrowing');
    if(p===path){
      assert.ok(overlap>29.5&&width<1.5);
      assert.equal(p.w,2.4);
    }
    if(p.id==='1338914863:0')assert.ok(overlap>3.69&&loss<3.84);
    before+=overlap;removed+=loss;
  }
  console.log({segments:reviewed.length,before,removed});
});
test('other renderers, paths and distinct grades do not inherit the correction',()=>{
  assert.equal(reviewedBridgePavingFor(WORLD.roads,false)(path),undefined);
  assert.equal(bridges.filter(reviewedBridgePavingFor([path,road],true)).length,1);
  assert.equal(reviewedBridgePavingFor([path,{...road,layer:2}],true)(path),undefined);
  const crossing={...path,tags:{...path.tags,footway:'crossing'}};
  assert.equal(reviewedBridgePavingFor([crossing,road],true)(crossing),undefined);
  const bend=byId('1349098675:0');
  assert.equal(reviewedBridgePavingFor([bend,byId('1305137459:3')],true)(bend),undefined);
});
