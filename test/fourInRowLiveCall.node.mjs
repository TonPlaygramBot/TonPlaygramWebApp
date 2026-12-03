import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
const app=read('webapp/src/App.jsx');
const overlay=read('webapp/src/components/GameLiveAvatarOverlay.jsx');
const game=read('webapp/src/pages/Games/FourInRowRoyal.jsx');
const server=read('bot/server.js');

test('Four in Row opens a call session only for an exact online match', () => {
  const scope = overlay.slice(overlay.indexOf('  const isOnline ='), overlay.indexOf('  const roomId ='));
  const contextFor = (params, gameSlug='fourinrowroyale', onlineOnly=true) => ({
    params: new URLSearchParams(params), gameSlug, onlineOnly, children:'blocked'
  });
  const evaluate = (context) => runInNewContext(`(() => {${scope} return 'session';})()`,context);
  for(const query of ['', 'mode=ai&tableId=t-1&accountId=10', 'mode=online&tableId=t-1',
    'mode=online&accountId=10', 'mode=online&accountId=10&tableId=bad%20room'])
    assert.equal(evaluate(contextFor(query)), 'blocked');
  assert.equal(evaluate(contextFor('mode=online&tableId=t_1&accountId=10')), 'session');
  assert.match(app, /<GameLiveAvatarOverlay gameSlug="fourinrowroyale" onlineOnly>/);
  assert.match(overlay, /data-fourinrow-live-avatar="self"/);
  assert.match(overlay, /data-fourinrow-live-avatar="opponent"/);
  assert.match(game, /syncedCallMatch\?\.tableId === onlineTableId && syncedCallMatch\?\.accountId === accountId/);
  assert.match(game, /data-fourinrow-live-avatar=\{callReady \? 'self' : undefined\}/);
});

test('signed match-seat membership is required for Four in Row calling', () => {
  const start=server.indexOf('const FOUR_LIVE_CALL_PREFIX');
  const end=server.indexOf('function ensureLiveChatRoom', start);
  assert.ok(start>=0 && end>start);
  const tableMap = new Map([
    ['t-1',{gameType:'fourinrow',players:[{id:10},{id:11}]}],
    ['t-2',{gameType:'murlan',players:[{id:10},{id:11}]}],
    ['only-one',{gameType:'fourinrow',players:[{id:10}]}]
  ]);
  const fx=runInNewContext(server.slice(start,end)+'\n({canJoinFourInRowLiveCall,fourInRowLiveCallMember})',{tableMap});
  const member=(playerId,authAccountId,expiresAt=Date.now()+60000)=>({data:{
    playerId,socialAuth:{auth:{accountId:authAccountId},expiresAt}
  }});
  const room='live-fourinrowroyale-t-1';
  assert.equal(fx.canJoinFourInRowLiveCall(member(10,10),room,10),true);
  assert.equal(fx.canJoinFourInRowLiveCall(member(11,11),room,11),true);
  assert.equal(fx.canJoinFourInRowLiveCall(member(12,12),room,12),false);
  assert.equal(fx.canJoinFourInRowLiveCall(member(10,12),room,12),false);
  assert.equal(fx.canJoinFourInRowLiveCall(member(10,10),'live-fourinrowroyale-t-2',10),false);
  assert.equal(fx.canJoinFourInRowLiveCall(member(10,10),'live-fourinrowroyale-only-one',10),false);
  assert.equal(fx.fourInRowLiveCallMember(member(10,10),room),true);
  assert.equal(fx.fourInRowLiveCallMember(member(10,10,0),room),false);
  assert.equal(fx.fourInRowLiveCallMember(undefined,room),false);
  assert.match(server, /privateUser = await requireSocialSocket\(socket\);\s*if \(!canJoinFourInRowLiveCall/);
  assert.match(server, /!fourInRowLiveCallMember\(io\.sockets\.sockets\.get\(targetSocketId\), rawRoomId\)/);
});

test('shared socket handlers admit only the two signed Four players and cleanly leave; Murlan remains unchanged', async () => {
  const helpers=server.slice(server.indexOf('const FOUR_LIVE_CALL_PREFIX'),server.indexOf('function ensureLiveChatRoom'));
  const from=server.indexOf("  socket.on('liveChat:join'");
  const handlers=server.slice(from,server.indexOf("  socket.on('friendCall:invite'",from));
  const setup=new Function('socket','tableMap','liveChatRooms','io','normalizeLiveChatRoomId',
    'ensureLiveChatRoom','requireSocialSocket','sendLiveChatPeers','emitDirectSocket','privateCalls',helpers+handlers);
  const rooms=new Map(), peers=[], io={sockets:{sockets:new Map()}};
  const tables=new Map([['four1',{gameType:'fourinrow',players:[{id:1},{id:2}]}]]);
  const getRoom=id=>{if(!rooms.has(id))rooms.set(id,new Map());return rooms.get(id);};
  const mk=(id,player,account=player)=>{
    const handlers=new Map(),events=[];
    const socket={id,data:{playerId:player,socialAuth:account==null?null:{auth:{accountId:account},expiresAt:Date.now()+60000}},
      emit:(...args)=>events.push(args),on:(name,fn)=>handlers.set(name,fn),join(){},leave(){},handlers,events};
    io.sockets.sockets.set(id,socket);
    setup(socket,tables,rooms,io,value=>value?'livechat:'+String(value).trim():'',getRoom,async current=>{
      const auth=current.data.socialAuth?.auth;
      if(!auth)throw Error('not signed');return auth;
    },(...args)=>peers.push(args),(...args)=>peers.push(args),{});
    return socket;
  };
  const a=mk('a',1), b=mk('b',2), duplicate=mk('duplicate',2), visitor=mk('visitor',3), noAuth=mk('anon',1,null);
  const roomId='live-fourinrowroyale-four1', key='livechat:'+roomId;
  const join=(socket,room=roomId)=>socket.handlers.get('liveChat:join')({roomId:room});
  await join(visitor);await join(noAuth);
  assert.equal(rooms.has(key),false);
  await join(a);await join(b);await join(duplicate);
  assert.equal(rooms.get(key).size,2);
  assert.ok(b.events.some(([name,event])=>name==='liveChat:participants'&&event.participants.length===1));
  assert.ok(duplicate.events.some(([name])=>name==='liveChat:room-full'));
  const signal=()=>a.handlers.get('liveChat:signal')({roomId,targetSocketId:b.id,data:{type:'offer'}});
  signal();assert.equal(peers.at(-1)[2],'liveChat:signal');
  const signals=peers.length;b.data.socialAuth.expiresAt=0;
  signal();assert.equal(peers.length,signals);
  a.handlers.get('liveChat:leave')({roomId});b.handlers.get('liveChat:leave')({roomId});
  assert.equal(rooms.has(key),false);
  assert.equal(a.data.liveChatRooms.size,0);
  assert.equal(b.data.liveChatRooms.size,0);
  await join(noAuth,'live-murlanroyale-other');
  assert.equal(rooms.get('livechat:live-murlanroyale-other').has(noAuth.id),true);
});
