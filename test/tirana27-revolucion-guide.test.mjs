import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { guideMotion, toggleGuide, ringRadius } from '../webapp/src/games/tiranastreets-november/revolucion/rallyGuide.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { fixedClock } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';

const idle = {x:0,y:0};
function approach(district=1, count=30) {
  const s = begin(0,false,{...preset('free'),district,count});
  step(s,idle,1/60);
  toggleGuide(s);
  assert.ok(s.session.guide);
  return s;
}

test('the walk approaches all seven gatherings, leaves the call to the player and never teleports',()=>{
  for(let district=0;district<7;district++){
    const s=approach(district,100), u=s.session;
    for(let i=0; i<490 && u.guide; ++i) {
      const {x,z}=s.player;
      step(s,idle,1/60);
      assert.ok(Math.hypot(x-s.player.x,z-s.player.z)<.14);
    }
    assert.ok(u.near,'district '+district);
    assert.ok(Math.hypot(s.player.x-u.target.x,s.player.z-u.target.z)<=ringRadius);
    assert.equal(u.guide,null);
    assert.equal(u.rounds,0);
    assert.equal(u.progress,0);
    assert.equal(u.calling,false);
    assert.equal(u.push,false);
  }
});

test('rotating the view never reverses the guide and the fixed clock preserves its trajectory',()=>{
  const positions = [30,60,120].map((rate,i)=>{
    const s=approach(), u=s.session, tick=fixedClock();
    u.camera.yaw=[0,Math.PI/2,Math.PI][i];
    for(let i=0;i<rate*.8;++i) tick(1/rate,dt=>step(s,idle,dt));
    assert.ok(s.player.z< -1);
    return [s.player.x,s.player.z];
  });
  assert.deepEqual(positions[0],positions[1]);
  assert.deepEqual(positions[0],positions[2]);
});

test('manual movement, guard, danger, a blocked route, and leaving the street all release assistance',()=>{
  for(const input of [{x:1},{dodge:true},{guard:true},{action:true},{use:true}]){
    const s=approach();
    step(s,{...idle,...input},1/60);
    assert.equal(s.session.guide,null);
  }
  const s=approach();
  s.stagger=.4;
  step(s,idle,1/60);
  assert.equal(s.session.guide,null);
  const stuck=approach();
  for(let i=0;i<60;i++)guideMotion(stuck,idle,{...idle},1/60);
  assert.equal(stuck.session.guide,null);
  assert.equal(stuck.session.calling,false);
  const exit=approach();
  assert.ok(walkOut(exit));
  assert.equal(exit.session.guide,null);
});
