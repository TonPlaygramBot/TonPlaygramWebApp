import assert from 'node:assert/strict';
import test from 'node:test';
import {equipRush, RUSH, rushStatus} from './rocketRush.mjs';
import {RACE_ITEM_RULES,stepRaceItems,shouldAIUseRaceItem} from './raceItems.mjs';
import {createRacer,makeTrack,STEP} from './simulation.mjs';
import {DriverDynamics} from './driverPose.mjs';
import {scoreCircuit} from './circuitBook.mjs';

const track={...makeTrack('tirana-prokop-mima'),width:12,points:[[0,0],[0,500],[500,500],[500,0]].map(([x,z])=>({x,z,width:12}))};
function setup() {
  const grid=['one','two','three'].map((id,i)=>Object.assign(createRacer(makeTrack('tirana-prokop-mima'),id,id,i),
    {x:0,z:50+9*i,yaw:0,velocityYaw:0,index:0,groundY:0,speed:15}));
  equipRush(grid);
  return grid;
}
const tick=(grid,n=1,start=2)=>{for(let i=0;i<n;i++)stepRaceItems(grid,track,STEP,start+i*STEP);};

test('rapid taps, reload, pause and personal supplies do not duplicate a shot',()=>{
  const [a]=setup();
  a.input.useItem=true;
  tick([a]);
  assert.equal(a.rush.shots,1);
  assert.equal(a.rush.reload,RUSH.reload);
  assert.ok(a.itemRocket);
  const saved=structuredClone(a);
  stepRaceItems([a],track,0,20);
  assert.deepEqual(a,saved);
  tick([a],220);
  assert.equal(a.rush.shots,1);
  assert.equal(a.raceItem,'rocket');
  assert.deepEqual(a.itemCooldowns,{});
  a.input.useItem=false; tick([a]);
  a.input.useItem=true;tick([a]);
  assert.equal(a.rush.shots,2);
  assert.equal(scoreCircuit({},{rush:rushStatus(a)}),undefined);
});

test('a timed shield intercepts two simultaneous arrivals for one turbo and reload',()=>{
  const [a,b,c]=setup();
  c.z=a.z; a.x=.98; c.x=-.98; // Two adjacent lanes, clear of each other at launch.
  a.input.useItem=c.input.useItem=b.input.shield=true;
  b.raceItem=null;b.rush.reload=2;
  tick([a,b,c],15);
  assert.equal(b.health,100);
  assert.equal(b.rush.blocks,2);
  assert.equal(b.rush.perfects,1);
  assert.equal(b.turbo,RUSH.bonus);
  assert.equal(b.boostEvent,1);
  assert.equal(b.raceItem,'rocket');
  assert.equal(b.itemDeflect.yaw,0);
  assert.equal(b.rush.lastCue,'counter');
  assert.equal(a.rush.hits+c.rush.hits,0);
  tick([a,b,c],360);
  assert.equal(b.rush.recharge,0);
  assert.equal(b.itemShield,0,'holding cannot trigger a fresh shield');
});

test('early shields block without bonus, expired shields allow a single hit',()=>{
  for(const expired of [false,true]){
    const [a,b]=setup();
    b.input.shield=true;tick([a,b],expired?72:30);
    b.input.shield=false;a.input.useItem=true;tick([a,b],18,4);
    assert.equal(b.rush.perfects,0);
    assert.equal(b.rush.blocks,expired?0:1);
    assert.equal(a.rush.hits,expired?1:0);
    assert.equal(b.health,expired?100-RACE_ITEM_RULES.hitDamage:100);
    if(expired){
      assert.ok(b.itemImpact.z<b.z);
      assert.equal(b.itemImpact.id,b.impactId);
    }
  }
});

test('crossing opponents are swept against the moving rocket, independent of array order',()=>{
  for(const reverse of [false,true]){
    const [a,b,c]=setup();
    Object.assign(b,{x:3,z:53});
    a.input.useItem=true;
    const racers=reverse?[c,b,a]:[a,b,c];
    stepRaceItems(racers,track,.05,4,racers.map(r=>({x:r===b?-3:r.x,z:r.z})));
    assert.equal(b.rush.blocks,0);
    assert.equal(a.rush.hits,1);
    assert.equal(b.health,88);
    assert.equal(c.health,100);
  }
});

test('rivals lead a crossing kart, ignore shielded karts and defend only against an approaching rocket',()=>{
  const [a,b]=setup();
  Object.assign(b,{x:3,velocityYaw:-Math.PI/2,speed:17});
  assert.ok(shouldAIUseRaceItem(a,[a,b],track,4));
  b.velocityYaw=Math.PI/2;
  assert.equal(shouldAIUseRaceItem(a,[a,b],track,4),false);
  Object.assign(b,{x:0,velocityYaw:0,itemShield:.9});
  assert.equal(shouldAIUseRaceItem(a,[a,b],track,4),false);
  b.ai=true;b.itemShield=0;
  a.itemRocket={x:0,z:50,y:.65,vx:0,vz:-52,life:1,index:0};
  tick([a,b]); assert.equal(b.itemShield,0);
  a.itemRocket.vz=52;tick([a,b]);
  assert.equal(b.itemShield,RUSH.shield);
});

test('the driver reacts on the launch clock with both hands on the rim and reduced motion support',()=>{
  const [a]=setup();
  const actor=new DriverDynamics();
  const baseline=actor.sample(a,2);
  a.input.useItem=true;tick([a]);
  const launch=actor.sample(a,2+STEP);
  assert.notEqual(baseline.torsoPitch,launch.torsoPitch);
  assert.ok(launch.headPitch>baseline.headPitch);
  for(const k of ['l','r'])assert.deepEqual(launch.arms[k].hand,baseline.arms[k].hand);
  const calm=actor.sample(a,2+STEP*2,true);
  assert.equal(calm.headPitch,0);
  assert.equal(calm.torsoPitch,0);
});
