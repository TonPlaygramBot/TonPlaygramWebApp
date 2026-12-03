import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as RACING_WORLD} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {GATE_FINISHES,STAGING_RESIDENTIAL_GATES,parkedGateParts,planParkedResidentialGate} from '../webapp/src/games/tirana-environment/residentialGateCore.mjs';
import {createResidentialGateVisual,previewResidentialGate} from '../webapp/src/games/tirana-environment/residentialGateVisual.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

const city={roads:[],buildings:[],water:[]};
const fixture={
  review:'matched-dated-public-view',landUse:'ordinary-residential',
  osmGateNode:1,sourceWays:[10,11],clearWidth:3.2,height:1.68,center:[0,0],
  alignment:[1,0],propertySide:1,leftMappedRun:2,rightMappedRun:2,style:'charcoal'
};
test('all finishes preserve the existing opening, dimension budget and material variety',()=>{
  for(const name of GATE_FINISHES){
    const parts=parkedGateParts(3.2,1.68,name);
    assert.ok(parts.length>=28&&parts.length<100);
    assert.ok(parts.every(p=>[p.x,p.y,p.z,p.w,p.h,p.d].every(Number.isFinite)&&p.w>0&&p.h>0&&p.d>0));
    assert.ok(parts.every(p=>Math.abs(p.x)-p.w/2>1.6));
    assert.ok(parts.some(p=>p.key==='pier-cap')&&parts.some(p=>p.key==='latch-pull'));
    assert.ok(new Set(parts.map(p=>p.color)).size>=3);
  }
  assert.deepEqual(parkedGateParts(0,1.68,'charcoal'),[]);
  assert.deepEqual(parkedGateParts(3.2,1.68,'unknown'),[]);
});
test('rejects missing provenance, nonresidential conflicts, unconfirmed flank or side',()=>{
  for(const change of [{review:'unreviewed'},{landUse:'nonresidential'},{osmGateNode:0},
    {sourceWays:[10]},{propertySide:0},{leftMappedRun:1},{rightMappedRun:1},{conflictingUse:true}]){
    assert.equal(planParkedResidentialGate({...fixture,...change},city),null);
  }
  const p=planParkedResidentialGate(fixture,city);
  assert.equal(p.parts.length,parkedGateParts(3.2,1.68).length);
  assert.equal(p.propertySide,1);
});
test('component clearance rejects sidewalks, buildings, water and closed race paths',()=>{
  const road={a:[-6,.45],b:[6,.45],w:.65,walk:true};
  const building={p:[[1.7,.2],[2.2,.2],[2.2,.6],[1.7,.6]]};
  const water=[[1.8,.1],[2.2,.1],[2.2,.6],[1.8,.6]];
  assert.equal(planParkedResidentialGate(fixture,{...city,roads:[road]}),null);
  assert.equal(planParkedResidentialGate(fixture,{...city,buildings:[building]}),null);
  assert.equal(planParkedResidentialGate(fixture,{...city,water:[water]}),null);
  const track={width:4,points:[[0,0],[40,0],[40,40],[0,40]]};
  assert.equal(planParkedResidentialGate({...fixture,center:[0,20]},city,ribbonExclusion(track)),null);
});
test('current Streets and Racing share the same map and there are no unverified live placements',()=>{
  assert.equal(WORLD,RACING_WORLD);
  assert.deepEqual(STAGING_RESIDENTIAL_GATES.map(s=>planParkedResidentialGate(s,WORLD)),[]);
});
test('actual Three model uses at most three instanced materials and disposes',()=>{
  for(const s of GATE_FINISHES){
    const model=previewResidentialGate(s), g=model.group;
    assert.ok(g.children.length>1&&g.children.length<=3);
    assert.ok(g.children.every(x=>x.isInstancedMesh&&x.instanceColor&&Number.isFinite(x.boundingSphere.radius)));
    const bounds=new THREE.Box3().setFromObject(g);
    assert.ok(bounds.min.x<-3&&bounds.max.x>3&&bounds.max.y>1.7);
    const disposed=new Set();
    for(const m of g.children)m.material.addEventListener('dispose',()=>disposed.add(m.uuid));
    const count=g.children.length;
    model.dispose();model.dispose();
    assert.equal(disposed.size,count);assert.equal(g.children.length,0);
  }
  assert.equal(createResidentialGateVisual({parts:[]}),null);
});
