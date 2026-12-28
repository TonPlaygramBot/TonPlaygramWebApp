import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFriendsTables } from '../bot/services/friendsTable.js';
import { friendsTable } from '../webapp/src/utils/friendsTable.js';

test('group survives two real table start notifications, ignores repeats and never creates seats', () => {
  const tables = new Map();
  const { act, maySeat, started, totals } = createFriendsTables({tables});
  const {code} = act('a',{action:'create'}).group;
  assert.equal(act('a',{action:'choose',game:'airhockey'}).error,'unavailable');
  const join = {action:'join',code};
  assert.equal(act('b',join).group.count,2);
  assert.equal(act('b',join).group.count,2);
  assert.equal(act('b',{action:'choose',game:'poolroyale'}).error,'unavailable');
  let previous;
  for (const game of ['airhockey','poolroyale']) {
    const {tableId} = act('a',{action:'choose',game}).group;
    assert.equal(act('b',{action:'read'}).group.tableId,tableId);
    assert.equal(tables.size,0);
    assert.equal(maySeat(previous,'b',game,2),false);
    assert.equal(maySeat(tableId,'x',game,2),false);
    assert.equal(maySeat(tableId,'b',game,2),true);
    assert.equal(maySeat(tableId,'b',game,4),false);
    if(game === 'airhockey')assert.equal(friendsTable('?tableId='+tableId,game).capacity,2);
    const table = {id:tableId,started:false,players:[{id:'b'},{id:'a'}]};
    tables.set(tableId,table);
    started(table);
    assert.equal(act('a',{action:'choose',game}).error,'in_play');
    assert.equal(act('c',join).error,'in_play');
    assert.equal(act('b',{action:'read'}).group.resume,false);
    table.started=true;
    started(table);
    started(table);
    assert.equal(act('b',{action:'read'}).group.resume,true);
    tables.delete(tableId);
    previous=tableId;
  }
  assert.deepEqual(totals(),{groups:1,joins:1,convertedJoins:1,firstMatches:1,secondMatches:1});
});
test('membership changes revoke old routes, transfer ownership and filter by seat count',()=>{
  const { act, maySeat } = createFriendsTables({tables:new Map()});
  const {code} = act('a',{action:'create'}).group;
  const join = {action:'join',code};
  act('b',join);
  const old = act('a',{action:'choose',game:'airhockey'}).group;
  assert.deepEqual(act('c',join).group.games,['ludobattleroyal']);
  assert.equal(maySeat(old.tableId,'a','airhockey',2),false);
  act('d',join);
  assert.equal(act('e',join).error,'full');
  const {tableId} = act('a',{action:'choose',game:'ludobattleroyal'}).group;
  assert.deepEqual(friendsTable('?amount=123&tableId='+tableId,'ludobattleroyal'),{tableId,capacity:4});
  assert.equal(friendsTable('?tableId='+tableId,'airhockey'),null);
  assert.equal(friendsTable('?tableId=airhockey-2-host-crew-short','airhockey'),null);
  act('a',{action:'leave'});
  assert.equal(act('b',{action:'read'}).group.host,true);
  assert.equal(maySeat(tableId,'b','ludobattleroyal',4),false);
});
test('room lifetime, privacy and resource limits',()=>{
  let time=0;
  const { act, sweep } = createFriendsTables({tables:new Map(),now:()=>time,capacity:1});
  assert.equal(act('',{action:'create'}).error,'sign_in');
  const {code} = act('test-private-id',{action:'create'}).group;
  assert.equal(act('test-2',{action:'create'}).error,'busy');
  assert.doesNotMatch(JSON.stringify(act('test-2',{action:'join',code})),/test-private-id/);
  time+=7200000;
  sweep();
  assert.equal(act('test-2',{action:'read'}).group,null);
  assert.equal(act('test-3',{action:'join',code}).error,'expired');
  assert.ok(act('test-3',{action:'create'}).group);
});

test('the host can plan another round without removing an active match or collecting another stake',async()=>{
  const tables=new Map();
  const {act,started,totals,maySeat}=createFriendsTables({tables});
  const {code}=act('a',{action:'create'}).group;
  act('b',{action:'join',code});
  const {tableId}=act('a',{action:'choose',game:'poolroyale'}).group;
  const table={id:tableId,started:true,players:[{id:'a'},{id:'b'}]};
  tables.set(tableId,table);
  started(table);
  assert.equal(maySeat(tableId,'a','poolroyale',2),false);
  const {rememberFriendSeat,resumeFriendSeat}=await import('../webapp/src/utils/friendsTable.js');
  const saved=new Map();
  global.window={sessionStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}};
  try {
    rememberFriendSeat(new URLSearchParams({mode:'online',accountId:'a',tableId,seat:'A',init:'private'}));
    const resume = resumeFriendSeat(act('a',{action:'read'}).group);
    assert.match(resume,/^\/games\/poolroyale\?/);
    assert.doesNotMatch(resume,/init|lobby|private/);
    assert.equal(resumeFriendSeat(act('b',{action:'read'}).group),'');
  } finally { delete global.window; }
  assert.ok(act('b',{action:'next',tableId}).error);
  assert.ok(act('a',{action:'next',tableId:'wrong'}).error);
  assert.equal(act('a',{action:'next',tableId}).group.tableId,null);
  assert.equal(tables.get(tableId),table);
  assert.ok(act('a',{action:'choose',game:'airhockey'}).group.tableId);
  assert.equal(totals().secondMatches,0);
});
test('a missed transition recovers only the confirmed player and table settings',()=>{
  const tables = new Map();
  const {act,started,restore}=createFriendsTables({tables});
  const {code}=act('a',{action:'create'}).group;
  act('b',{action:'join',code});
  const {tableId:id}=act('a',{action:'choose',game:'airhockey'}).group;
  const table={id,started:true,gameType:'airhockey',maxPlayers:2,stake:100,gameStartPayload:{tableId:id},players:[{id:'a'},{id:'b'}]};
  tables.set(id,table);
  started(table);
  assert.equal(restore(id,'a','airhockey',2,100),table);
  assert.equal(restore(id,'a','airhockey',2,200),null);
  assert.equal(restore(id,'unknown','airhockey',2,100),null);
  table.players.pop();
  assert.equal(restore(id,'b','airhockey',2,100),null);
});
