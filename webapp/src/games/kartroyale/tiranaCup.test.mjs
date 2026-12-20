import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyCup, cupStandings, cupGrid, CUP_STAGES, CUP_KEY, CUP_GRID, saveCup, readCup} from './tiranaCup.mjs';

function finish(index, order=CUP_GRID) {
  // The local race ends when the player crosses. Everyone ahead has already finished.
  const playerPlace = order.indexOf('you');
  return {playerId:'you',trackId:CUP_STAGES[index].id,online:false,
    racers:order.map((id,i)=>({id,finished:i<=playerPlace}))};
}

test('one result per leg with a reverse grid, points for active rivals and no TPG side effects',()=>{
  const first = classifyCup([],finish(0));
  assert.deepEqual(cupGrid(first),CUP_GRID.slice().reverse());
  assert.equal(classifyCup(first,finish(0)),null);
  const second = classifyCup(first,finish(1,cupGrid(first)));
  assert.deepEqual(cupStandings(second).find(r => r.id === 'you').points, [10, 1]);
  const third = classifyCup(second,finish(2));
  assert.equal(cupStandings(third)[0].total,21);
  assert.equal(classifyCup(third,finish(2)),null);
  assert.equal(classifyCup([],{...finish(0),online:true}),null);
  assert.equal(classifyCup([],finish(0,CUP_GRID.map(()=> 'you'))),null);
  assert.equal(classifyCup([],{...finish(0),trackId:'tirana-brryli'}),null);
});
test('the latest finish breaks equal scores, even between first and second',()=>{
  const first = classifyCup([],finish(0));
  const swapped=CUP_GRID.slice();
  [swapped[0],swapped[1]]=[swapped[1],swapped[0]];
  const second=classifyCup(first,finish(1,swapped));
  const [a,b]=cupStandings(second);
  assert.equal(a.total,b.total);
  assert.equal(a.id,'ai-1');
  assert.equal(cupGrid(second).at(-1),a.id);
});
test('retirements, timeout and unfinished grid score zero, including the player',()=>{
  const result=finish(0);
  result.racers[2].retired=true;
  assert.equal(cupStandings(classifyCup([],result)).at(-1).id,'ai-2');
  result.racers[0].finished=false;
  assert.ok(cupStandings(classifyCup([],result)).every(r=>r.total===0));
  result.racers[1].finished=true;
  assert.equal(cupStandings(classifyCup([],result))[0].total,10);
});
test('resume only ordered Cup legs with valid unique drivers and tolerate denied storage',t=>{
  const memory=new Map([['racingRoyal.kart','apex']]);
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(()=>previous?Object.defineProperty(globalThis,'localStorage',previous):delete globalThis.localStorage);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>memory.get(key),setItem:(k,v)=>memory.set(k,v)
  }});
  const first=classifyCup([],finish(0));
  assert.ok(saveCup(first));
  assert.deepEqual(readCup(),first);
  assert.equal(memory.size,2);
  for(const value of ['bad','null', '[null]', JSON.stringify([...first,...first]),
    JSON.stringify([{...first[0],order:['you','you']}]), JSON.stringify([{...first[0],order:['unknown']}])]) {
    memory.set(CUP_KEY,value);
    assert.deepEqual(readCup(),[]);
  }
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('disabled')}});
  assert.deepEqual(readCup(),[]);
  assert.equal(saveCup(first),false);
});
