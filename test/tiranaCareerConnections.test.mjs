import test from 'node:test';
import assert from 'node:assert/strict';
import {createExploreRooms} from '../bot/services/exploreRooms.mjs';

function fixture() {
  let time=10000;
  const engine={
    WORLD:{bounds:[-5000,-3500,3600,3100]},
    createState:()=>({players:{}}),
    addPlayer(state,member){state.players[member.id]={};},
    publicState:state=>structuredClone(state),
    advanceState(){}, removePlayer(){}
  };
  const service=createExploreRooms({engine,autoTick:false,now:()=>time,resolveProfile:async accountId=>({accountId,nickname:accountId})});
  const user=id=>{
    const socket={id,connected:true,events:[],emit(event,data){this.events.push({event,data});},
      data:{playerId:id,auth:{accountId:id},socialAuth:{auth:{socialVerified:true,accountId:id},expiresAt:time+60000}}};
    const ask=(action,payload={})=>service.request(socket,{accountId:id,clientId:id,action,roomId:socket.roomId,...payload});
    const join=async (options={},action='join-career')=>{
      const snap=await ask(action,options);
      socket.roomId=snap.id;
      socket.playerId=snap.playerId;
      return snap;
    };
    return {ask,join,socket};
  };
  return {service,user,advance:ms=>{time+=ms;service.tick();}};
}

test('Career requires the verified social identity throughout membership',async()=>{
  const {user,service,advance}=fixture(),a=user('alice'),b=user('bob');
  const auth=a.socket.data.socialAuth;
  delete a.socket.data.socialAuth;
  await assert.rejects(a.join(),/Sign in/);
  a.socket.data.socialAuth=auth;
  await assert.rejects(a.join({accountId:'bob'}),/Sign in/);
  const room=await a.join();
  await b.join();
  a.socket.data.socialAuth.expiresAt=1;
  a.socket.events.length=0;
  await b.ask('chat',{text:'hello'});
  assert.equal(a.socket.events.length,0);
  await assert.rejects(a.ask('snapshot'),/Sign in/);
  advance(1);
  assert.equal(service.rooms.get(room.id).members.size,1);
});

test('separate Career and Racing groups, invite-only joining, no simulation or paid poker invites',async()=>{
  const {user,service}=fixture(),a=user('a'),b=user('b'),c=user('c'),d=user('d');
  const race=await a.join({},'join');
  const city=await b.join();
  assert.notEqual(city.id,race.id);
  assert.equal('state' in city,false);
  assert.equal(service.rooms.get(city.id).state,null);
  await assert.rejects(c.join({roomId:race.id}),/not found/);
  await assert.rejects(c.join({roomId:city.id},'join'),/not found/);
  const privateGroup=await c.join({private:true});
  assert.notEqual(privateGroup.id,city.id);
  const invited=await d.join({roomId:privateGroup.id});
  assert.equal(invited.id,privateGroup.id);
  await assert.rejects(d.ask('input',{input:{x:1}}),/social only/);
  await assert.rejects(c.ask('game-invite',{to:d.socket.playerId,gameId:'texasholdem'}),/Choose a game/);
  const {invitation}=await c.ask('game-invite',{to:d.socket.playerId,gameId:'poolroyale'});
  assert.equal(invitation.status,'pending');
  await d.ask('game-invite-response',{id:invitation.id,accept:true});
  assert.equal((await c.ask('snapshot')).invitations[0].status,'accepted');
});

test('proximity signaling requires two nearby opt-ins, fresh positions and no block',async()=>{
  const {user,advance}=fixture(),a=user('a'),b=user('b');
  await a.join();await b.join();
  const epoch=async (user,nearby)=>{
    const {epoch}=await user.ask('prepare-media',{nearby});
    if(nearby)await assert.rejects(user.ask('media',{epoch,media:{camera:true}}),/voice only/);
    await user.ask('media',{epoch,media:{microphone:true}});
    return epoch;
  };
  const offer={type:'offer',sdp:{type:'offer',sdp:'v=0'}};
  const from=await epoch(a,true);
  let to=await epoch(b,false);
  const signal=()=>a.ask('signal',{to:b.socket.playerId,epoch:from,toEpoch:to,data:offer});
  await a.ask('presence',{x:0,z:0});
  await b.ask('presence',{x:5,z:0});
  await assert.rejects(signal(),/unavailable/);
  to=await epoch(b,true);
  await b.ask('presence',{x:40,z:0});
  await assert.rejects(signal(),/unavailable/);
  advance(250);
  await b.ask('presence',{x:35,z:0});
  await signal();
  const peer=(await a.ask('snapshot')).members.find(member=>member.id===b.socket.playerId);
  assert.equal(peer.callJoined,true);
  assert.equal('position' in peer,false);
  advance(3001);
  await assert.rejects(signal(),/unavailable/);
  await a.ask('presence',{x:0,z:0});await b.ask('presence',{x:5,z:0});
  await signal();
  await a.ask('block',{to:b.socket.playerId});
  await assert.rejects(signal(),/unavailable/);
  assert.equal((await b.ask('snapshot')).members.length,1);
});

test('optional avatars require reciprocal sharing, bounded movement, fresh positions and 120m visibility',async()=>{
  const {user,advance}=fixture(),a=user('a'),b=user('b');
  await a.join();await b.join();
  const position=async()=> (await a.ask('snapshot')).members.find(m=>m.id===b.socket.playerId).position;
  await b.ask('share-avatar',{enabled:true});
  await b.ask('presence',{x:100,z:0});
  await a.ask('presence',{x:0,z:0});
  assert.equal(await position(),undefined);
  await a.ask('share-avatar',{enabled:true});
  for(const x of [-5001,3601,Infinity,NaN]){
    await a.ask('presence',{x,z:0});
    assert.equal(await position(),undefined);
  }
  await a.ask('presence',{x:0,z:0});
  assert.deepEqual(await position(),{x:100,z:0,yaw:0});
  advance(250);
  await b.ask('presence',{x:1,z:0});
  assert.equal((await position()).x,100);
  await b.ask('presence',{x:121,z:0});
  assert.equal(await position(),undefined);
  advance(250);
  await b.ask('presence',{x:120,z:0});
  assert.equal((await position()).x,120);
  await a.ask('share-avatar',{enabled:false});
  assert.equal(await position(),undefined);
  await a.ask('share-avatar',{enabled:true});
  await a.ask('presence',{x:0,z:0});
  advance(3000);
  assert.equal(await position(),undefined);
});
