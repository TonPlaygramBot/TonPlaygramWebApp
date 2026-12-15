import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FootstepClock,wetSole} from './recordedFootsteps.mjs';
import {turiGroundCadence} from './street-career/groundMotion.mjs';

for(const march of [false,true])test('ground contacts are independent of frame rate and never replay a paused frame, march='+march,()=>{
  function steps(hz,speed){
    const clock=new FootstepClock(march), p={x:0,z:9};
    let total=0;
    for(let i=0;i<=hz*5;i++){
      const time=i/hz;
      p.x=time*speed;
      total+=Number(clock.step(p,time,true)>0);
      assert.equal(clock.step(p,time,true),0);
    }
    return total;
  }
  for(const speed of [0,1.5,3.1,4.2,6.2,7.6,10]){
    const contacts=steps(60,speed);
    assert.equal(contacts,steps(30,speed));
    assert.equal(contacts,steps(120,speed));
    if(speed===0)assert.equal(contacts,0);
    else if(!march){
      const clip=speed>3.38 ? 'Run' : 'Walk';
      const duration=(clip==='Run'?19:31)/30;
      assert.equal(contacts,Math.floor(10*turiGroundCadence(speed,clip,duration)/duration));
    }
  }
});

test('walls, rides, airborne movement, player replacement and district jumps cannot produce a phantom step',()=>{
  const clock=new FootstepClock(),p={x:0,z:0};
  for(let i=0;i<40;i++)assert.equal(clock.step(p,i/60,true),0);
  p.x=42;
  assert.equal(clock.step(p,.7,true),0);
  p.x=42.8;
  assert.equal(clock.step(p,.8,false),0);
  p.x=43.8;
  assert.equal(clock.step(p,.9,true),0);
  assert.equal(clock.step({...p,x:44.8},1,true),0);
  assert.equal(clock.step(p,0,true),0);
  assert.equal(clock.step(p,2,true),0);
  for(let i=0;i<6;i++){
    const sample=wetSole(i);
    assert.ok(sample.start+sample.duration<2);
  }
});
