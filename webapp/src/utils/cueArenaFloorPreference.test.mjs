import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readCueArenaEntryNativeFloor as read,saveCueArenaFloorPreference as save} from './cueArenaFloorPreference.mjs';
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),map};};
test('automatic or historical shared frame rate is not consent',()=>{
 const s=storage();s.setItem('snookerFrameRate','uhd120');
 for(const g of ['pool','snooker'])for(const p of ['fhd60','qhd90','uhd120'])assert.equal(read(g,p,s),false);
});
test('separate exact explicit markers and shared legacy preference untouched',()=>{
 const s=storage();s.setItem('snookerFrameRate','qhd90');
 assert.equal(save('pool','uhd120',s),true);assert.equal(read('pool','uhd120',s),true);
 assert.equal(read('snooker','uhd120',s),false);assert.equal(read('pool','qhd90',s),false);
 assert.equal(save('snooker','uhd120',s),true);assert.equal(read('snooker','uhd120',s),true);
 assert.equal(s.getItem('snookerFrameRate'),'qhd90');
});
test('selecting every valid lower option clears only that game',()=>{
 const s=storage();
 for(const [game,choices] of [['pool',['fhd60','qhd90']],['snooker',['hd50','fhd60','fhd90','qhd90']]]){
  const other=game==='pool'?'snooker':'pool';save(other,'uhd120',s);
  for(const choice of choices){save(game,'uhd120',s);assert.equal(save(game,choice,s),true);assert.equal(read(game,'uhd120',s),false);assert.equal(read(other,'uhd120',s),true);}
 }
});
test('invalid, prototype, missing, corrupt and stale values fail closed',()=>{
 const s=storage();for(const g of ['__proto__','constructor','other',undefined]){assert.equal(save(g,'uhd120',s),false);assert.equal(read(g,'uhd120',s),false);}
 for(const bad of ['old','Ultra','true','',null,undefined]){assert.equal(save('pool',bad,s),false);s.setItem('tpg:pool:explicit-native-floor:v1',bad);assert.equal(read('pool','uhd120',s),false);}
 save('pool','uhd120',s);assert.equal(read('pool','qhd90',s),false);
});
test('snapshot remains captured while next-entry choice changes',()=>{
 const s=storage();const visit1=read('pool','uhd120',s);save('pool','uhd120',s);
 assert.equal(visit1,false);const visit2=read('pool','uhd120',s);assert.equal(visit2,true);
 save('pool','qhd90',s);assert.equal(visit2,true);assert.equal(read('pool','uhd120',s),false);
});
test('storage blocked or not retained fails closed for runtime until successful explicit choice',()=>{
 const s=storage();save('pool','uhd120',s);
 const broken={getItem:s.getItem,setItem(){throw new Error('Quota')}};assert.equal(save('pool','fhd60',broken),false);
 assert.equal(read('pool','uhd120',s),false);
 const noOp={getItem:s.getItem,setItem(){}};assert.equal(save('pool','fhd60',noOp),false);
 assert.equal(read('pool','uhd120',s),false);
 assert.equal(read('snooker','uhd120',{getItem(){throw Error('blocked')}}),false);
 assert.equal(save('pool','uhd120',s),true);assert.equal(read('pool','uhd120',s),true);
});
