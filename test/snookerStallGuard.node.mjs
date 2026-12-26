import test from 'node:test';
import assert from 'node:assert/strict';
import {createShotStallGuard,consumeSnookerPhysicsTime} from '../webapp/src/games/snooker/physicsClock.ts';

test('the same free shot reaches contact despite 4.5s passing before tick 103',()=>{
  function play(ms, old) {
    const guard=createShotStallGuard(4500), clock={remainderMs:0};
    const ball={pos:{x:0,y:0},active:true};
    let time=0,tick=0;
    while(tick<750){
      time+=ms;
      const {steps}=consumeSnookerPhysicsTime(clock,ms);
      for(let i=0;i<steps;++i){
        tick++;
        ball.pos.x+=1;
        guard.step(10,[ball]);
      }
      if(old ? time>=4500 : guard.stalled(10))break;
    }
    return tick;
  }
  assert.equal(play(650,true),84);
  assert.ok(play(650,false)>=750);
  assert.ok(play(1000/60,false)>=750);
});
test('only 540 consecutive unchanged simulation steps trigger fallback and a fresh shot resets it',()=>{
  const guard=createShotStallGuard(4500);
  const ball={pos:{x:0,y:0},active:true,lift:0};
  for(let i=0;i<540;i++)guard.step(10,[ball]);
  assert.equal(guard.stalled(10),false);
  ball.lift=.00001;
  guard.step(10,[ball]);
  assert.equal(guard.stalled(10),false);
  for(let i=0;i<540;i++)guard.step(10,[ball]);
  assert.equal(guard.stalled(10),true);
  assert.equal(guard.stalled(11),false);
  guard.step(11,[ball]);
  assert.equal(guard.stalled(11),false);
});
