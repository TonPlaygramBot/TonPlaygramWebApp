import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const hook = readFileSync(new URL('../../webapp/src/hooks/useLiveVideoChat.js', import.meta.url), 'utf8');
function serverHarness(backgammon) {
  const helper = server.slice(server.indexOf('function normalizeLiveChatRoomId('), server.indexOf('const billiardLiveSweep'));
  const handlers = server.slice(server.indexOf("  socket.on('liveChat:join'"), server.indexOf("  socket.on('friendCall:invite'"));
  return new Function('backgammon',`
    const liveChatRooms=new Map(), tableMap=new Map(), io={sockets:{sockets:new Map()}};
    const sendLiveChatPeers=(room,excluded,e,p)=>{for(const sid of liveChatRooms.get(room)?.keys()||[])if(sid!==excluded)io.sockets.sockets.get(sid)?.emit(e,p)};
    const emitDirectSocket=(io,sid,e,p)=>io.sockets.sockets.get(sid)?.emit(e,p);
    const requireSocialSocket=async s=>{if(!(s.data.socialAuth?.expiresAt>Date.now()))throw Error();return {accountId:s.data.socialAuth.auth.accountId,nickname:'Verified'}};
    const privateCalls={canJoin:()=>true,get:()=>({state:'accepted'})};
    ${helper}
    function socketFor(id,account,room,options={}) {
      const events=[],h={};
      const socket={id,connected:true,data:{playerId:account,socialAuth:account?{auth:{accountId:account},expiresAt:Date.now()+50000}:null},rooms:new Set(room?[room]:[]),on:(e,f)=>h[e]=f,emit:(e,p)=>events.push([e,p]),join:r=>socket.rooms.add(r),leave:r=>socket.rooms.delete(r),...options};
      io.sockets.sockets.set(id,socket);
      ${handlers}
      return {socket,h,events};
    }
    return {socketFor,tableMap,liveChatRooms,removeSocketFromLiveChat,pruneSocketBilliardLiveMembership};
  `)(backgammon);
}
test('billiard room requires strict proof, canonical game/table seat, room, and no duplicate device; signal and cleanup follow verified members', async()=>{
  const h=serverHarness(), roomId='live-snookerroyale-t', key='livechat:'+roomId;
  h.tableMap.set('t',{gameType:'snookerroyale',players:[{id:'1'},{id:'2'}]});
  const A=h.socketFor('A','1','t'), B=h.socketFor('B','2','t'), X=h.socketFor('X','3','t'),
    D=h.socketFor('D','1','t'), U=h.socketFor('U',null,'t'), Q=h.socketFor('Q','1',null);
  const join=(p,id=roomId)=>p.h['liveChat:join']({roomId:id,participant:{displayName:'Forged'}});
  for(const p of [X,U,Q]){await join(p);assert.equal(p.events.at(-1)[0],'liveChat:room-full');}
  for(const id of ['live-poolroyale-t','live-snookerroyale-guessed','live-snookerroyale','live-snookerroyale-']){await join(A,id);assert.equal(A.events.at(-1)[0],'liveChat:room-full');}
  await join(A);await join(B);
  assert.equal(h.liveChatRooms.get(key).size,2);
  assert(!A.socket.rooms.has(key));
  assert.equal(h.liveChatRooms.get(key).get('A').displayName,'Verified');
  await join(D);assert.equal(D.events.at(-1)[0],'liveChat:room-full');
  const signal=(p,id=roomId)=>p.h['liveChat:signal']({roomId:id,targetSocketId:'B',data:{type:'offer'}});
  const before=B.events.length;signal(X);assert.equal(B.events.length,before);
  signal(A);assert.equal(B.events.at(-1)[0],'liveChat:signal');
  assert.equal(B.events.at(-1)[1].participant.accountId,undefined);
  signal(A,'live-poolroyale-t');assert.equal(B.events.length,before+1);
  B.socket.data.socialAuth.auth.accountId='3';
  h.pruneSocketBilliardLiveMembership(B.socket);
  assert.equal(B.events.at(-1)[0],'liveChat:room-full');
  assert.equal(A.events.at(-1)[0],'liveChat:peer-left');
  assert.equal(h.liveChatRooms.get(key).size,1);
  h.removeSocketFromLiveChat(A.socket);assert(!h.liveChatRooms.has(key));
});
test('Pool valid seats, table closure revokes both, and unrelated legacy / friend paths remain unchanged',async()=>{
  const h=serverHarness(),roomId='live-poolroyale-p',key='livechat:'+roomId;
  h.tableMap.set('p',{gameType:'poolroyale',players:[{id:'1'},{id:'2'}]});
  const A=h.socketFor('A','1','p'),B=h.socketFor('B','2','p');
  for(const p of [A,B])await p.h['liveChat:join']({roomId});
  assert.equal(h.liveChatRooms.get(key).size,2);
  h.tableMap.delete('p');h.pruneSocketBilliardLiveMembership(A.socket);
  assert(!h.liveChatRooms.has(key));
  assert(A.events.some(([e,p])=>e==='liveChat:room-full'&&p.roomId===roomId));
  assert(B.events.some(([e,p])=>e==='liveChat:room-full'&&p.roomId===roomId));
  const legacy=h.socketFor('legacy',null,null);await legacy.h['liveChat:join']({roomId:'live-checkersbattleroyal-original'});
  assert(legacy.socket.rooms.has('livechat:live-checkersbattleroyal-original'));
  const friend=h.socketFor('friend','1',null);await friend.h['liveChat:join']({roomId:'friend-call-private'});
  assert(h.liveChatRooms.get('livechat:friend-call-private').has('friend'));
  assert(!friend.socket.rooms.has('livechat:friend-call-private'));
});
function clientHarness(securedBilliardRoom=true){
  const source=hook.slice(hook.indexOf('    const matchesCurrentRoom'),hook.indexOf("    socket.on('connect', handleSocketConnect)"));
  return new Function('securedBilliardRoom',`
    const state={connected:false,stopped:0,err:'',upserts:0,offers:0,signals:0,closes:0};
    const safeRoomId='live-snookerroyale-t',deniedBilliardRoomRef={current:false},localStreamRef={current:{}},socket={id:'self'},EMPTY_MEDIA_STATE={};
    const setIsConnected=v=>state.connected=v,stopLiveChat=()=>{state.stopped++;localStreamRef.current=null;state.connected=false},setError=v=>state.err=v,
      upsertRemotePeer=()=>state.upserts++,createOfferForPeer=()=>state.offers++,ensurePeerConnection=()=>{state.signals++;return null},closePeer=()=>state.closes++;
    ${source}
    return {state,deniedBilliardRoomRef,handleParticipants,handlePeerJoined,handleSignal,handlePeerLeft,handleMediaState,handleRoomFull,handleAuthenticationRequired,handleSocketDisconnect};
  `)(securedBilliardRoom);
}
test('secured call hook ignores wrong-room events and releases local resources from denial, auth expiry or disconnect without resurrecting',async()=>{
  let r=clientHarness();
  const wrong={roomId:'live-poolroyale-t',participants:[{socketId:'r'}],socketId:'r',fromSocketId:'r',data:{type:'offer'}};
  r.handleParticipants(wrong);r.handlePeerJoined(wrong);await r.handleSignal(wrong);r.handlePeerLeft(wrong);r.handleMediaState(wrong);r.handleRoomFull(wrong);
  assert(Object.values(r.state).every(v=>!v));
  const good={...wrong,roomId:'live-snookerroyale-t'};
  r.handleParticipants(good);assert(r.state.connected);assert.equal(r.state.upserts,1);
  r.handlePeerJoined(good);await r.handleSignal(good);r.handlePeerLeft(good);r.handleMediaState(good);
  assert.deepEqual([r.state.offers,r.state.signals,r.state.closes,r.state.upserts],[1,1,1,2]);
  r.handleRoomFull({...good,message:'denied'});
  assert.equal(r.state.stopped,1);assert(!r.state.connected);assert.equal(r.state.err,'denied');assert(r.deniedBilliardRoomRef.current);
  r.handleParticipants(good);assert(!r.state.connected);
  r=clientHarness();r.handleAuthenticationRequired();assert.equal(r.state.stopped,1);
  r=clientHarness();r.handleSocketDisconnect();assert.equal(r.state.stopped,1);
  r=clientHarness(false);r.handleRoomFull(wrong);assert.equal(r.state.stopped,0);assert(r.state.err);
});
test('retired Oligarchs rooms reject legacy clients instead of opening a public call', async () => {
  const h = serverHarness();
  for (const roomId of ['live-oligarchs', 'live-oligarchs-TABLE2', ' live-OLIGARCHS-TABLE2 ']) {
    for (const id of ['guest', 'verified']) {
      const player = h.socketFor(id, id === 'verified' ? id : null);
      await player.h['liveChat:join']({ roomId });
      assert.equal(player.events.at(-1)[0], 'liveChat:room-full');
      assert.equal(player.socket.rooms.size, 0);
    }
    assert.equal(h.liveChatRooms.size, 0);
  }
});

test('Backgammon call holds two verified seats, excludes outsiders and revokes expired members', async () => {
  const roomId = 'live-backgammon-TABLE2';
  const key = 'livechat:' + roomId;
  const active = new Set(['a', 'b', 'c']);
  const h = serverHarness({
    liveAccount(socket, code) {
      return code === 'TABLE2' && active.has(socket.id) ? socket.data.playerId : null;
    }
  });
  const [a, b, c, x] = ['a', 'b', 'c', 'x'].map(id => h.socketFor(id, id));
  const join = p => p.h['liveChat:join']({ roomId });
  await join(x);
  assert.equal(x.events.at(-1)[0], 'liveChat:room-full');
  await join(a);
  await join(b);
  await join(c);
  assert.equal(c.events.at(-1)[0], 'liveChat:room-full');
  assert.equal(h.liveChatRooms.get(key).size, 2);
  assert(!a.socket.rooms.has(key));
  assert.equal(b.events.at(-1)[1].participants.length, 1);
  assert(b.events.at(-1)[1].participants.every(p => !p.accountId));
  const signal = { roomId, targetSocketId: 'a', data: { type: 'offer' } };
  b.h['liveChat:signal'](signal);
  assert.equal(a.events.at(-1)[0], 'liveChat:signal');
  active.delete('b');
  b.h['liveChat:signal'](signal);
  assert.equal(a.events.at(-1)[0], 'liveChat:peer-left');
  assert.equal(b.events.at(-1)[0], 'liveChat:room-full');
  assert.equal(h.liveChatRooms.get(key).size, 1);
});
