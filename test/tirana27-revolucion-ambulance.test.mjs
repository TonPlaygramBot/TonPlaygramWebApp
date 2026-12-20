import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAmbulance, dispatchAmbulance, stepAmbulance } from '../webapp/src/games/tiranastreets-november/revolucion/ambulance.mjs';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { districts } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { toptaniIndex, toptaniFocus } from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';

const live=district=>begin(0,false,{...preset('free'),district});
const step=1/60;

test('every district admits a single reversible run, patient lift and boarded handoff',()=>{
  for (const district of districts.keys()) {
    const s=live(district), a=createAmbulance();
    s.session.field.ambulance=a;
    s.player.z=district===toptaniIndex?toptaniFocus:-9;
    assert.ok(dispatchAmbulance(a,-1,s.player));
    assert.equal(dispatchAmbulance(a,4,{x:2,z:-11}),false);
    const events=[];
    for (let i=1;i<=410;i++) {
      const event=stepAmbulance(s,a,step);
      if (event) events.push([event,i]);
      assert.equal(a.patient,-1);
      if (i===153) {
        assert.equal(a.phase,'collect');
        assert.ok(a.cot.carrying && a.door===1);
        assert.equal(a.cot.x,s.player.x);
        assert.equal(a.cot.z,s.player.z);
        assert.ok(a.cot.y<.3);
      }
      if (i===266) {
        assert.equal(a.cot.x,a.x);
        assert.ok(a.cot.fold===1 && a.cot.y>.8);
        assert.equal((a.z-a.cot.z)*a.direction,1.5);
      }
      if (i===288) {
        assert.equal(a.phase,'depart');
        assert.ok(a.loaded && !a.cot.carrying && !a.door);
      }
      if (district===toptaniIndex) assert.ok(a.z-2.92>-44.65);
    }
    assert.deepEqual(events,[['boarded',288],['complete',396]]);
    assert.equal(a.phase,'idle');
    assert.ok(dispatchAmbulance(a,0,{x:2,z:-14}));
    assert.equal(a.loaded,false);
    assert.equal(a.age,0);
  }
});

test('dispatch and transfer are interruptible by pause, outcome or walking, with no movement on invalid ticks',()=>{
  const s=live(1), a=createAmbulance();
  assert.equal(dispatchAmbulance(a,-2,s.player),false);
  assert.equal(dispatchAmbulance(a,-1,{x:NaN,z:0}),false);
  assert.ok(dispatchAmbulance(a,1,{x:1,z:-22}));
  for(let i=0;i<179;i++) stepAmbulance(s,a,step);
  const before=structuredClone(a);
  assert.ok(before.cot.carrying);
  for(const dt of [-1,0,Infinity,NaN]) stepAmbulance(s,a,dt);
  for(const [source,key] of [[s,'paused'],[s,'outcome'],[s.tour,'walking']]) {
    source[key]=true;
    for(let i=0;i<50;i++) stepAmbulance(s,a,step);
    source[key]=false;
  }
  assert.deepEqual(a,before);
});

test('the ambulance leaves a solid and a parked kart untouched and declines a walled-in transfer',()=>{
  const s=live(4), a=createAmbulance(), f=s.session.field;
  f.supportKarts=[{x:.33,z:-34}];
  s.duel.walls.push({minX:-5,maxX:-1,minY:0,maxY:3,minZ:-37,maxZ:-34,material:'wall'});
  assert.ok(dispatchAmbulance(a,-1,{x:0,z:-40}));
  stepAmbulance(s,a,step);
  assert.ok(a.x>2 || a.direction<0);
  const b=createAmbulance();
  s.duel.walls=[{minX:-9,maxX:9,minY:0,maxY:3,minZ:-38,maxZ:-37,material:'wall'},
    {minX:-9,maxX:9,minY:0,maxY:3,minZ:-43,maxZ:-42,material:'wall'}];
  assert.ok(dispatchAmbulance(b,-1,{x:0,z:-40}));
  assert.equal(stepAmbulance(s,b,step),'complete');
  assert.equal(b.loaded,false);
  assert.equal(b.phase,'idle');
});
