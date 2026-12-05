import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { Server } from 'socket.io';
import { resolveSocialUser, verifySocialCredentials } from '../middleware/socialAuth.js';
import { mountTiranaRoyalePreview, TIRANA_ROYALE_PREVIEW_NAMESPACE as ns } from '../services/tiranaRoyalePreviewSocket.js';

const tick = 1_850_000_000_000;
const fixtureSecret = 'tirana-royale-signed-loopback-fixture';
function sign(id) {
  const params = new URLSearchParams({ auth_date:String(tick / 1000), user:JSON.stringify({ id }) });
  const canonical = [...params].map(([k,v]) => k + '=' + v).sort().join('\n');
  const key = createHmac('sha256','WebAppData').update(fixtureSecret).digest();
  params.set('hash',createHmac('sha256',key).update(canonical).digest('hex'));
  return { initData:params.toString() };
}

// Minimal EIO v4 / Socket.IO v4 protocol client for this isolated test. Use
// native WebSocket so a bot-only dependency install can run it (Node >=22).
function client(url, auth) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const events = [];
  let accept, deny;
  const connected = new Promise((r,j)=>{ accept=r; deny=j; });
  const deadline = setTimeout(()=>deny(new Error('handshake timeout')),1800);
  function end(error) {
    clearTimeout(deadline);
    deny(error);
    for (const waiter of pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    pending.clear();
  }
  ws.addEventListener('error', () => end(new Error('transport error')));
  ws.addEventListener('close', () => end(new Error('transport closed')));
  ws.addEventListener('message', ({data}) => {
    if (typeof data !== 'string') return;
    if (data[0] === '0') ws.send('40'+ns+','+JSON.stringify(auth));
    else if (data === '2') ws.send('3');
    else if (data.startsWith('40'+ns+',')) { clearTimeout(deadline); accept(); }
    else if (data.startsWith('44'+ns+',')) end(new Error(JSON.parse(data.slice(ns.length+3)).message));
    else if (data.startsWith('41'+ns+',')) end(new Error('namespace disconnected'));
    else if (data.startsWith('42'+ns+',')) events.push(JSON.parse(data.slice(ns.length+3)));
    else if (data.startsWith('43'+ns+',')) {
      const found = /^(\d+)(\[.*)$/.exec(data.slice(ns.length+3));
      if (!found || !pending.has(found[1])) return;
      const { resolve, timer } = pending.get(found[1]);
      pending.delete(found[1]);
      clearTimeout(timer);
      resolve(JSON.parse(found[2])[0]);
    }
  });
  return { connected, events, close(){ ws.close(); }, async act(name, body = null) {
    await connected;
    const key = String(++id);
    return new Promise((resolve,reject)=>{
      const timer = setTimeout(()=>{
        pending.delete(key);
        reject(new Error('ack timeout: '+name));
      },1800);
      pending.set(key,{resolve,reject,timer});
      ws.send('42'+ns+','+key+JSON.stringify(['royale:'+name,body]));
    });
  }};
}

test('real loopback Socket.IO: signed two-client lobby, round start, reconnect', { timeout:7000 }, async t=>{
  const http = createServer((req,res)=>res.writeHead(404).end());
  const io = new Server(http, { transports:['websocket'], maxHttpBufferSize:64*1024 });
  const fixture = mountTiranaRoyalePreview(io,{
    env:{NODE_ENV:'test',TIRANA_ROYALE_SIGNED_PREVIEW:'1'},
    now:()=>tick,
    resolveUser: credentials => resolveSocialUser(credentials,{
      verify: input => verifySocialCredentials(input,{now:tick,botToken:fixtureSecret,maxAgeSeconds:120}),
      findUser: async ({telegramId})=>[501,502].includes(telegramId) ? {accountId:'fixture-'+telegramId} : null,
    }),
  });
  const clients = [];
  t.after(async ()=>{
    for (const c of clients) c.close();
    fixture.close();
    await new Promise(resolve=>io.close(resolve));
  });
  await new Promise((resolve,reject)=>{
    http.once('error',reject);
    http.listen(0,'127.0.0.1',resolve);
  });
  const url='ws://127.0.0.1:'+http.address().port+'/socket.io/?EIO=4&transport=websocket';
  const dial=auth=>{ const c=client(url,auth); clients.push(c); return c; };
  const forged = dial({accountId:'fixture-501'});
  await assert.rejects(forged.connected,/reauthentication_required/);
  const a=dial(sign(501)), b=dial(sign(502));
  await Promise.all([a.connected,b.connected]);
  const room=await a.act('create');
  assert.equal(room.ok,true);
  const code=room.room.code;
  const guest=await b.act('join',{ code, accountId:'fixture-501' });
  assert.equal(guest.ok,true);
  assert.notEqual(guest.seatId,room.seatId);
  assert.equal((await b.act('start')).error,'not_host');
  assert.equal((await a.act('ready',{ready:true})).ok,true);
  assert.equal((await b.act('ready',{ready:true})).ok,true);
  assert.equal((await a.act('start')).room.phase,'round');
  const restored=dial(sign(502));
  const rejoined=await restored.act('join',{code});
  assert.equal(rejoined.seatId,guest.seatId);
  assert.equal(rejoined.room.phase,'round');
  assert.equal((await a.act('read')).room.seats.length,2);
  assert.deepEqual(restored.events.at(-1),['royale:room',{ room:rejoined.room, seatId:guest.seatId }]);
  assert.doesNotMatch(JSON.stringify([rejoined,a.events,restored.events]),/fixture-50|initData|lease/);
});
