import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { cancelArcade, commandArcade, kits, novaPulses, chainWindow } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { scoreTour, walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle = { x:0, y:0 };
const game = practice => begin(0,false,{ ...preset('sandbox'), practice });
const advance = (s,n) => { for (let i=0;i<n;i++) step(s,idle,tick); };
const volley = kits.nova.wind + kits.nova.active;
function use(s,kind,x=0,y=0) {
  commandArcade(s,{type:'select',kind});
  if (x || y) commandArcade(s,{type:'aim',x,y});
  commandArcade(s,{type:'down'});
  commandArcade(s,{type:'up'});
}

for (const kind of ['flare','nova']) {
  test(kind + ' spends once, respects shields and panels and never removes health or armor',()=>{
    for (const practice of ['contact','guard','panel']) {
      const s=game(practice), d=s.duel;
      const partner=d.actors[d.partner].duel;
      const stock=d.player.ammo[kind], {health,armor}=partner;
      use(s,kind);
      // Drain the bounded sound queue on each frame like MarchAudio.
      // The longer Nova display runs alongside autonomous crowd cues.
      const contacts=[];
      const ticks=kind==='nova' ? Math.ceil((volley+kits.nova.follow)/tick) : 128;
      for(let i=0;i<ticks;i++){
        step(s,idle,tick);
        contacts.push(...d.sounds.splice(0).filter(e=>e.author===-1));
      }
      assert.equal(contacts.length,kind==='nova'?novaPulses:1);
      assert.equal(new Set(contacts.map(e=>e.id)).size,contacts.length);
      assert.equal(d.player.ammo[kind],stock-1);
      assert.equal(health,partner.health);
      assert.equal(armor,partner.armor);
      assert.equal(d.score,Number(practice==='contact'));
      assert.equal(d.chain,d.score);
      assert.equal(d.zones.length,0);
      for (const c of contacts) {
        assert.equal(c.result,({contact:'hit',guard:'blocked',panel:'miss'})[practice]);
        assert.equal(c.material,({contact:'body',guard:'shield',panel:'glass'})[practice]);
        assert.equal(c.target,practice==='panel'?null:d.partner);
      }
    }
  });
  test(kind + ' interruption keeps stock, empty stock cannot start and restart clears effects',()=>{
    const s=game('contact'), {player}=s.duel;
    const before=player.ammo[kind];
    use(s,kind);
    advance(s,6);
    cancelArcade(s);
    assert.equal(player.ammo[kind],before);
    assert.equal(s.duel.last.result,'interrupted');
    advance(s,60);
    player.ammo[kind]=0;
    use(s,kind);
    advance(s,30);
    assert.equal(player.action,null);
    assert.equal(s.duel.shots.length,0);
    const fresh=game('contact');
    assert.equal(fresh.duel.player.ammo[kind],before);
    assert.equal(fresh.duel.last,null);
    assert.equal(fresh.duel.zones.length+fresh.duel.shots.length+fresh.duel.effects.length,0);
  });
}

test('steering during a volley samples the live centre ray and the clock is frame independent',()=>{
  const run=fps=>{
    const s=game('contact'), clock=fixedClock();
    const log=[];
    use(s,'nova');
    // Mirror the renderer's per-frame audio drain. The bounded queue also
    // carries crowd cues and cannot retain a whole extended volley.
    for(let i=0;i<fps*Math.ceil(volley+1);i++) {
      clock(1/fps,()=>{
        if (s.duel.player.action?.pulses===2 && !s.session.camera.yaw)
          commandArcade(s,{type:'aim',x:1.3,y:-.45});
        step(s,idle,tick);
      });
      log.push(...s.duel.sounds.splice(0).filter(e=>e.author===-1));
    }
    assert.equal(log.length,novaPulses);
    assert.equal(log[0].material,'body');
    assert.ok(log.at(-1).x>1 && log.at(-1).material!=='body');
    assert.equal(s.events.filter(e=>e==='novaPulse').length,novaPulses);
    assert.equal(s.duel.score,1);
    return log;
  };
  assert.deepEqual(run(10),run(30));
  assert.deepEqual(run(60),run(120));
});

test('loss of capture after release stops future beats without taking a second charge',()=>{
  const s=game('panel');
  use(s,'nova');
  advance(s,26);
  const count=s.duel.player.action.pulses;
  assert.ok(count>0 && count<novaPulses);
  const before=s.duel.player.ammo.nova;
  commandArcade(s,{type:'cancel'});
  advance(s,120);
  assert.equal(s.duel.player.ammo.nova,before);
  assert.equal(s.duel.sounds.filter(e=>e.author===-1).length,count);
  assert.equal(s.duel.player.action,null);
});

test('one ground burst creates one temporary field, with no updates while paused',()=>{
  const s=game('contact');
  use(s,'flare',.95,-.68);
  advance(s,60);
  const d=s.duel, z=d.zones[0];
  assert.equal(z.kind,'flare');
  assert.equal(d.zones.length,1);
  assert.equal(d.last.id,z.id);
  assert.equal(d.last.material,'asphalt');
  const saved=structuredClone(d.zones);
  cancelArcade(s);
  fixedClock()(0,()=>assert.fail('paused'));
  assert.deepEqual(d.zones,saved);
  advance(s,Math.ceil(z.life/tick)+1);
  assert.equal(d.zones.length,0);
});

test('a district can be won solely from five scored contacts and pays its refill once',()=>{
  const s=game(),d=s.duel;
  // Use an isolated moving partner and the live tour bookkeeping in this fixture.
  d.partner=d.actors.find(a=>a.faction==='police').id;
  d.practice='contact';
  const initial=d.player.ammo.flare;
  for(let n=1;n<=5;n++) {
    use(s,'flare');
    advance(s,92);
    assert.equal(d.score,n);
    assert.equal(d.chain,n);
    if(n<5) assert.deepEqual(s.tour.completed,[]);
    if(n===3) assert.ok(s.boost>0);
  }
  assert.equal(s.session.rounds,0);
  assert.deepEqual(s.tour.completed,[0]);
  const after=d.player.ammo.flare;
  assert.equal(after,initial-4);
  scoreTour(s);
  assert.equal(d.player.ammo.flare,after);
  advance(s,Math.ceil(chainWindow/tick)+1);
  assert.equal(d.chain,0);
  assert.equal(d.bestChain,5);
  assert.ok(walkOut(s));
  assert.equal(d.obstacles.length+d.shots.length+d.zones.length,0);
});
