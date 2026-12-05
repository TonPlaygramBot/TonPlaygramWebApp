import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHmac, randomBytes} from 'node:crypto';
import {test} from 'node:test';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {Server} from 'socket.io';
import {io} from 'socket.io-client';

// Run explicitly: node --experimental-vm-modules --test test/poolRoyaleSocketLoopback.node.mjs
// Real Socket.IO transports, exact production client module and Pool relay.
// The fixture owns both accounts. Registration, matchmaking and TPG API are
// local test doubles; this is not an application authentication or wallet test.
test('Pool recovers the current seat after consecutive reconnects over real Socket.IO', {timeout:12000}, async () => {
const source=await readFile(new URL('../webapp/src/pages/Games/poolRoyaleOnlineFlow.js',import.meta.url),'utf8');
const m=new vm.SourceTextModule(source);
const blank={
 '../../utils/telegram.js':['ensureAccountId','getTelegramFirstName','getTelegramId','getTelegramUsername'],
 '../../utils/api.js':['getAccountBalance','addTransaction'],
 '../../utils/socket.js':['socket','refreshSocketAuthIdentity']
};
await m.link(async name=>new vm.SyntheticModule(blank[name],function() {
 for(const k of blank[name]) this.setExport(k,()=>{throw Error('unwired '+k)});
}));
await m.evaluate();

const server=createServer();
const sockets=new Server(server,{serveClient:false});
const fixtureKey=randomBytes(32);
const token=id=>createHmac('sha256',fixtureKey).update(id).digest('hex');
sockets.use((s,next)=>s.handshake.auth.proof===token(s.handshake.auth.accountId)?next():next(new Error('fixture authentication failed')));
let releaseStale;
let staleBeginResolve;
const staleBegin=new Promise(r=>staleBeginResolve=r);
let restoredResolve;
const restored=new Promise(r=>restoredResolve=r);
const events=[];
const roster=[];
const poolStates=new Map(),tableMap=new Map();
const serverSource=await readFile(new URL('../bot/server.js',import.meta.url),'utf8');
const relay=serverSource.slice(serverSource.indexOf("  socket.on('joinPoolTable'"),serverSource.indexOf("  socket.on('joinSnookerTable'"));
assert.ok(relay.includes("socket.on('poolShot'"));
const attachRelay=new Function('socket','tableMap','poolStates','poolTournaments','resolveTpcIdentity','ensureRegistered','registerConnection',relay);

const tableId='local-pool';
tableMap.set(tableId,{gameType:'poolroyale',players:roster});
let aRegisters=0;
sockets.on('connection',s=>{
 const id=s.handshake.auth.accountId;
 let ready=false;
 attachRelay(s,tableMap,poolStates,{},x=>x.accountId,(sock,id2)=>ready&&id2===id,async()=>{});
 s.on('register',(p,ack)=>{
  assert.equal(p.tpcAccountNumber,id);
  events.push(['register',id,s.id]);
  if(id==='a' && ++aRegisters===2){
   releaseStale=()=>ack({success:true});
   staleBeginResolve();
   return;
  }
  ready=true;
  ack({success:true});
 });
 s.on('seatTable',async(p,ack)=>{
  assert.equal(p.accountId,id);assert.equal(ready,true);
  events.push(['seat',id,p.poolSeatRecovery??false]);
  if(!roster.some(x=>x.accountId===id))roster.push({id,accountId:id});
  await s.join(tableId);
  const started=roster.length===2;
  const gameStart={tableId,players:roster.slice(),currentTurn:'a'};
  ack({success:true,tableId,players:roster.slice(),started,...(started?{gameStart}:{})});
  if(p.poolSeatRecovery)restoredResolve();
  if(started)sockets.to(tableId).emit('gameStart',gameStart);
 });
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const clients=[];
const setup=id=>{
 const sock=io(url,{transports:['websocket'],autoConnect:false,reconnection:false,forceNew:true,auth:{accountId:id,proof:token(id)}});
 clients.push(sock);
 const refs=Object.fromEntries(['accountIdRef','matchPlayersRef','pendingTableRef','cleanupRef','spinIntervalRef','stakeDebitRef','matchTimeoutRef','seatTimeoutRef'].map(k=>[k,{current:null}]));
 const ledger=[];const view={};let startResolve;const started=new Promise(r=>startResolve=r);
 const state=Object.fromEntries(['setMatchingError','setMatchStatus','setMatching','setIsSearching','setMatchPlayers','setReadyList','setSpinningPlayer'].map(k=>[k,v=>view[k]=v]));
 const launch=()=>m.namespace.runPoolRoyaleOnlineFlow({
   stake:{amount:0,token:'MOCK'},mode:'online',variant:'american',playType:'regular',tableSize:'pro',state,refs,timeouts:{register:750,seat:2500,matchmaking:6500},onGameStart:startResolve,
   deps:{socket:sock,ensureAccountId:async()=>id,getAccountBalance:async()=>({balance:0}),
   getTelegramId:()=>id,getTelegramFirstName:()=>id,getTelegramUsername:()=>id,addTransaction:async(...a)=>ledger.push(a)}
 });
 return {sock,refs,ledger,view,started,launch};
};
const limit=(p,msg)=>{let t;return Promise.race([p,new Promise((_,j)=>t=setTimeout(()=>j(Error(msg)),3500))]).finally(()=>clearTimeout(t));};
const waitFor=async f=>{for(let i=0;i<260;i++){if(f())return;await new Promise(r=>setTimeout(r,10));}throw Error('predicate failed');};
const a=setup('a'), b=setup('b');
try{
 assert.equal((await a.launch()).success,true);
 await waitFor(()=>a.refs.pendingTableRef.current===tableId);
 a.sock.disconnect().connect();
 await limit(staleBegin,'first resync did not register');
 a.sock.disconnect().connect();
 await limit(restored,'second resync failed to restore prior seat while stale ACK held');
 releaseStale();
 assert.equal((await b.launch()).success,true);
 const [aStart,bStart]=await limit(Promise.all([a.started,b.started]),'both clients did not receive match start');
 assert.equal(aStart.tableId,tableId);
 assert.equal(bStart.tableId,tableId);
 assert.deepEqual(aStart.roster,bStart.roster);
 assert.equal(aStart.roster.length,2);
 assert.equal(events.filter(([kind,id,recovery])=>kind==='seat'&&id==='a'&&recovery).length,1);
 for(const c of [a,b])assert.equal(c.ledger.length,1,'fixture ledger must have exactly one mock reservation and no refund');
 const emitAck=(c,event,data)=>c.sock.timeout(1500).emitWithAck(event,{tableId,accountId:c===a?'a':'b',...data});
 await Promise.all([a,b].map(async c=>assert.deepEqual(await emitAck(c,'joinPoolTable',{}),{success:true,revision:0})));
 const remote=once(b.sock,'poolState');
 assert.deepEqual(await emitAck(a,'poolShot',{state:{activePlayer:'B',frameOver:false},layout:[{id:'cue',pos:{x:1,y:2}}]}),{success:true,revision:1});
 const [shot]=await limit(remote,'second client did not receive shot');
 assert.equal(shot.state.activePlayer,'B');assert.equal(shot.revision,1);
 const recovered=once(b.sock,'poolState');
 await Promise.all([emitAck(b,'joinPoolTable',{}),limit(recovered,'second client did not receive cached state')]);
 assert.deepEqual((await recovered)[0],shot);
} finally {
 await Promise.all([a,b].map(c=>c.refs.cleanupRef.current?.({preserveSeat:true})));
 clients.forEach(s=>s.disconnect());
 await new Promise(r=>sockets.close(r));
}
});
