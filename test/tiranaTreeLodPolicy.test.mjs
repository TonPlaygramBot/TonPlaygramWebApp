import test from 'node:test';
import assert from 'node:assert/strict';
import {useMediumTree,importedTreeBudget,selectImportedTree} from '../webapp/src/games/tirana-street-life/treeLodPolicy.mjs';
test('10m hysteresis holds both directions and battery uses closer threshold',()=>{
 for(const battery of [false,true]){
  const outer=battery?35:55,inner=outer-10;
  assert.equal(useMediumTree(outer,false,battery),false);
  assert.equal(useMediumTree(outer+.01,false,battery),true);
  for(let d=inner+.01;d<outer;d++){
   assert.equal(useMediumTree(d,true,battery),true);
   assert.equal(useMediumTree(d,false,battery),false);
  }
  assert.equal(useMediumTree(inner,true,battery),false);
 }
 assert.equal(useMediumTree(NaN),false);
});
test('combined imported tree budget remains8high and3battery',()=>{
 assert.equal(importedTreeBudget(false),8);assert.equal(importedTreeBudget(true),3);
});

function levels(){
 const trace=[];
 const make=name=>({ready:false,unavailable:false,enabled:true,
  request(){trace.push(name);},
  add(tree,battery){assert.equal(tree,'tree');assert.equal(battery,true);return this.ready&&this.enabled;}
 });
 return {trace,close:make('close'),medium:make('medium')};
}
test('a cold medium-only view never requests the larger close model',()=>{
 const {trace,close,medium}=levels();
 assert.equal(selectImportedTree('tree',true,true,true,close,medium),null);
 assert.deepEqual(trace,['medium']);
 medium.ready=true;
 assert.equal(selectImportedTree('tree',true,true,true,close,medium),'medium');
 assert.deepEqual(trace,['medium','medium']);
});
test('a cold near view starts the bridge and promotes once close is ready',()=>{
 const {trace,close,medium}=levels();
 assert.equal(selectImportedTree('tree',true,false,true,close,medium),null);
 assert.deepEqual(trace,['medium','close']);
 medium.ready=true;
 assert.equal(selectImportedTree('tree',true,false,true,close,medium),'bridge');
 close.ready=true;
 assert.equal(selectImportedTree('tree',true,false,true,close,medium),'close');
 assert.deepEqual(trace,['medium','close','medium','close','close']);
});
test('medium-only views reuse already-loaded close and request it if medium fails',()=>{
 const {trace,close,medium}=levels();
 close.ready=true;
 assert.equal(selectImportedTree('tree',true,true,true,close,medium),'close');
 assert.deepEqual(trace,['medium']);
 close.ready=false;medium.unavailable=true;
 assert.equal(selectImportedTree('tree',true,true,true,close,medium),null);
 assert.deepEqual(trace,['medium','medium','close']);
});
test('an unbridged layer retains the prior request ordering',()=>{
 const {trace,close,medium}=levels();
 assert.equal(selectImportedTree('tree',true,true,false,close,medium),null);
 assert.deepEqual(trace,['medium','close']);
 trace.length=0;
 assert.equal(selectImportedTree('tree',true,false,false,close,medium),null);
 assert.deepEqual(trace,['close']);
});
