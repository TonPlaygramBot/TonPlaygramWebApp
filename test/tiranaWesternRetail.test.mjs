import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {arterialFrontageModel} from '../webapp/src/games/tirana-street-life/arterialFrontageModel.mjs';
import {reviewedMyslymModels,REVIEWED_MYSLYM_FRONTS} from '../webapp/src/games/tirana-street-life/reviewedMyslymFronts.mjs';

const myslym=ARTERIAL_FRONTAGES.filter(s=>s.street==='Rruga Myslym Shyri');
const kavaja=ARTERIAL_FRONTAGES.filter(s=>s.street==='Rruga e Kavajës');

function bay(model,width,depth){
  for(const part of [...model.parts,...model.trim]){
    assert.ok(part.p.length===3&&part.p.every(Number.isFinite),model.id);
    assert.ok(part.s.length===3&&part.s.every(v=>v>0&&Number.isFinite(v)));
    assert.ok(Math.abs(part.p[0])+part.s[0]/2<=width/2+1e-7);
    assert.ok(part.p[2]+part.s[2]/2<=depth);
  }
  for(const sign of model.signs){
    assert.equal(sign.s.length,3,'a two-axis plane still needs a finite Z scale in the label matrix');
    assert.ok(sign.s.every(v=>Number.isFinite(v)&&v>0));
    assert.equal(sign.plain,true);
  }
  const display=model.display;
  assert.ok(display.tile>=0&&display.tile<12);
  for(const pane of display.panes){
    assert.ok(pane.u>=-1e-6&&pane.u+pane.du<=1.000001);
    assert.ok(pane.v>=-1e-6&&pane.v+pane.dv<=1.000001);
    assert.ok(pane.z>0&&pane.z<=depth);
  }
}

test('mapped west shops use different entry layouts inside the same wall, sign and part budgets',()=>{
  assert.deepEqual([myslym.length,kavaja.length],[12,36]);
  for(const site of [...myslym,...kavaja]){
    const m=arterialFrontageModel(Object.freeze({...site}));
    assert.deepEqual(m,arterialFrontageModel(site));
    assert.deepEqual([m.id,m.x,m.z,m.yaw],[site.id,site.x,site.z,site.yaw]);
    assert.deepEqual(m.signs.map(s=>s.text),site.name?[site.name]:[]);
    assert.ok(m.parts.length<=24&&m.trim.length<=19);
    assert.equal(m.parts.filter(p=>p.awningGlow).length,1);
    bay(m,site.width,.15);
    const [left,right,door]=m.display.panes;
    assert.ok(left.x+left.w/2<right.x-right.w/2);
    if(myslym.includes(site))assert.ok(right.x+right.w/2<door.x-door.w/2);
    else assert.equal(door.x,0);
    assert.ok(!arterialFrontageModel({...site,visualStyle:'authored'}).trim);
  }
});

test('the existing room atlas carries the correct merchandise for each mapped use',()=>{
  const expected={clothes:4,car_parts:5,car:5,bed:6,furniture:6,interior_decoration:6,art:7,florist:8,shoes:9};
  const seen=new Set();
  for(const s of [...myslym,...kavaja]){
    if(!expected[s.kind])continue;
    const {display}=arterialFrontageModel(s);
    assert.equal(display.fitting,expected[s.kind]);
    seen.add(display.fitting);
  }
  assert.deepEqual([...seen].sort(),[4,5,6,7,8,9]);
});

test('reviewed Çam corner windows occupy the existing shop slots, including a complete sign transform',()=>{
  const buildings=REVIEWED_MYSLYM_FRONTS.map(s=>({
    id:s.host,h:4,p:[...s.edge,[s.edge[1][0],s.edge[1][1]+5]]
  }));
  const fronts=reviewedMyslymModels({origin:[41.3275,19.8188],buildings,roads:[]});
  assert.deepEqual(fronts.map(m=>m.display.tile),[3,9]);
  for(const m of fronts){
    assert.equal(m.display.panes.length,1);
    assert.ok(m.parts.length<=12&&m.trim.length<=15);
    bay(m,m.width,.27);
  }
});
