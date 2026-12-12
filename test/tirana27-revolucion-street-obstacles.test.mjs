import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, distance, joinTour, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { clearPath, sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { stepCrowd } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { resolveObstacles, updateObstacles } from '../webapp/src/games/tiranastreets-november/revolucion/streetObstacles.mjs';

const idle = {x:0,y:0,action:false,sprint:false};
const start = (mode='free',config={}) => begin(0,false,{...preset(mode),...config});
const blocked = (p,b) => Math.abs(p.x-b.x) < .725+.39 && Math.abs(p.z-b.z) < .56+.39;
function run(s,n) {
  for (let f=0; f<n; f++) step(s,idle,tick);
}

test('the fixed campaign clock gives a nonblocking warning, a solid bin and a cooldown', () => {
  const s = start(), {obstacles} = s.duel;
  run(s,179);
  assert.equal(obstacles.length,0);
  run(s,1);
  const [b] = obstacles;
  assert.ok(b && !b.active && b.age < tick);
  assert.equal(b.warn,2);
  assert.match(s.notice,/bin/);
  const from = {x:b.x,y:1,z:b.z+2}, to = {...from,z:b.z-2};
  assert.ok(clearPath(s,from,to));
  run(s,119);
  assert.equal(b.active,false);
  run(s,1);
  assert.equal(b.active,true);
  assert.equal(clearPath(s,from,to),false);
  const hit = sweep(s,from,to,0,null);
  assert.equal(hit.material,'metal');
  assert.ok(Math.abs(hit.z-b.z-.56) < 1e-6);
  assert.ok(clearPath(s,{...from,y:1.5},{...to,y:1.5}));
  assert.ok(clearPath(s,{...from,x:0},{...to,x:0}));
  run(s,599);
  assert.equal(obstacles.length,1);
  run(s,1);
  assert.equal(obstacles.length,0);
  assert.ok(clearPath(s,from,to));
  run(s,539);
  assert.equal(obstacles.length,0);
  run(s,1);
  assert.equal(obstacles[0].id,2);
  assert.equal(obstacles[0].active,false);
});

test('the site uses the session seed independently of the director and leaves both sides open', () => {
  function site(seed) {
    const s = start('sandbox',{seed}), before = s.session.director.seed;
    updateObstacles(s,3);
    assert.equal(s.session.director.seed,before);
    const b = s.duel.obstacles[0];
    assert.ok(Math.abs(b.x)-.725-.39 > 2);
    assert.ok(6.05-Math.abs(b.x)-.725-.39 > 1);
    assert.ok(distance(b,s.session.target)>4);
    for (const item of [...s.gearPickups,s.cheer,s.starMist.glove,...s.starMist.stars,s.session.item.pad]) {
      assert.ok(distance(item,b)>2.3);
    }
    for (const truck of s.trucks) assert.ok(Math.abs(b.x-truck.x)>4);
    return b;
  }
  assert.deepEqual(site(2027),site(2027));
  assert.notDeepEqual(site(2027),site(2028));
  for (let seed=0;seed<24;seed++) site(seed);
});

test('entering a warning skips the wave without moving Turi, and moving objectives have priority', () => {
  const s = start(), d = s.duel;
  updateObstacles(s,3);
  const [b] = d.obstacles;
  Object.assign(s.player,{x:b.x,z:b.z});
  const before = {...s.player};
  updateObstacles(s,2);
  resolveObstacles(s,tick);
  assert.equal(d.obstacles.length,0);
  assert.deepEqual(s.player,before);
  updateObstacles(s,19);
  const [next] = d.obstacles;
  assert.ok(next && distance(s.player,next)>2);
  updateObstacles(s,2);
  assert.ok(next.active);
  Object.assign(s.session.target,{x:next.x,z:next.z});
  resolveObstacles(s,tick);
  assert.equal(d.obstacles.length,0);
});

test('solid faces stop inward momentum, preserve sliding and protect Turi and both factions', () => {
  const s = start();
  updateObstacles(s,5);
  const [b] = s.duel.obstacles;
  const police = s.duel.actors.find(a=>a.faction==='police');
  const marcher = s.duel.actors.find(a=>a.faction==='marcher');
  Object.assign(s.player,{x:b.x,z:b.z+.8,vx:1.5,vz:-4});
  Object.assign(police,{x:b.x-1,z:b.z,vx:1,vz:-1.5});
  Object.assign(marcher,{x:b.x+.9,z:b.z,vx:-1,vz:2});
  resolveObstacles(s,tick);
  for (const actor of [s.player,police,marcher]) assert.equal(blocked(actor,b),false);
  assert.equal(s.player.vz,0);
  assert.equal(s.player.vx,1.5);
  assert.equal(police.vx,0);
  assert.equal(police.vz,-1.5);
  assert.equal(marcher.vx,0);
  assert.equal(marcher.vz,2);
  assert.equal(s.resolve,100);

  // Also exercise the actual campaign hook after crowd and arcade movement.
  const live = start();
  live.nextEffect = Infinity;
  run(live,301);
  const [bin] = live.duel.obstacles;
  Object.assign(live.player,{x:bin.x,z:bin.z-1.2,vx:0,vz:0});
  function sprint(x,y,n) {
    for (let i=0;i<n;i++) {
      step(live,{...idle,x,y,sprint:true},tick);
      assert.equal(blocked(live.player,bin),false);
    }
  }
  sprint(0,-1,50);
  assert.ok(Math.abs(live.player.z-bin.z+.95)<1e-6);
  assert.equal(live.player.vz,0);
  sprint(-Math.sign(bin.x),0,25);
  sprint(0,-1,25);
  assert.ok(live.player.z>bin.z+1);
});

test('an NPC detours around the bin and reaches the original goal on either axis', () => {
  for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const s = start(), crowd = s.session.crowd;
    crowd.agents.length = 1;
    const [a] = crowd.agents;
    const b = {id:1,x:3.5,z:-29,age:3,warn:2,life:12,active:true};
    Object.assign(s.duel,{obstacleClock:6,obstacleWave:1,obstacles:[b]});
    Object.assign(a,{x:b.x-3*dx,z:b.z-3*dz,pace:2});
    const goal = {moving:true,x:b.x+3*dx,z:b.z+3*dz};
    a.duel.brain = goal;
    const frame = {stage:0,player:s.player,event:'gather',focus:s.session.director.focus,
      tension:40,trucks:s.trucks,hazards:[],time:0};
    for (let n=0;n<360;n++) {
      frame.time += tick;
      updateObstacles(s,tick);
      stepCrowd(crowd,frame,tick);
      assert.ok(distance(a,b)>1.5,'detour before contact');
      resolveObstacles(s,tick);
      assert.ok(Math.abs(a.x)<=8.7 && a.z>=-70 && a.z<=3);
    }
    assert.ok(distance(a,goal)<.2);
    assert.equal(s.duel.obstacles[0],b);
  }
});

test('pause freezes the event and travel, restart, practice and Story clear it', () => {
  const s = start('sandbox');
  run(s,301);
  const snapshot = structuredClone(s.duel.obstacles);
  const time = s.duel.obstacleClock;
  updateObstacles(s,0);
  resolveObstacles(s,0);
  assert.equal(s.duel.obstacleClock,time);
  assert.deepEqual(s.duel.obstacles,snapshot);
  assert.ok(walkOut(s));
  assert.deepEqual(s.duel.obstacles,[]);
  assert.equal(s.duel.obstacleClock,0);
  assert.equal(s.duel.obstacleWave,0);
  run(s,190);
  assert.deepEqual(s.duel.obstacles,[]);
  assert.ok(joinTour(s));
  assert.equal(s.duel.obstacleClock,0);
  run(s,180);
  assert.equal(s.duel.obstacles[0].id,1);
  assert.deepEqual(start('sandbox').duel.obstacles,[]);
  for (const other of [begin(0),begin(0,true),...['panel','contact','guard'].map(practice=>start('sandbox',{practice}))]) {
    updateObstacles(other,5);
    assert.deepEqual(other.duel.obstacles,[]);
    assert.equal(other.duel.obstacleClock,0);
  }
});
