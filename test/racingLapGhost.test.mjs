import assert from 'node:assert/strict';
import test from 'node:test';
import {ghostKey, raceGhostKey, ghostOpacity, GhostRecorder, sampleGhost} from '../webapp/src/games/kartroyale/ghostLap.mjs';

const track={id:'city',width:10,points:[{x:0,z:0},{x:0,z:80}]};
const dry=raceGhostKey(track,'apex',false);

test('the grid uses independent kart, surface and geometry keys and leaves solo records intact',()=>{
  const keys=[
    dry,ghostKey(track,'apex'),raceGhostKey(track,'apex',true),
    raceGhostKey(track,'oopi',false),raceGhostKey({...track,width:11},'apex',false),
    raceGhostKey({...track,id:'park'},'apex',false)
  ];
  assert.equal(new Set(keys).size,keys.length);
  const data=new Map();
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const recorder=new GhostRecorder(storage,dry);
  const racer={lap:1,lapStartedAt:1,x:10,z:30,yaw:0};
  recorder.update(racer,1);
  racer.z=42;
  recorder.update(racer,7);
  racer.lap=2;racer.lapStartedAt=13;racer.z=30;
  racer.telemetry={lastLap:{valid:true,time:12,sectors:[3,3,3,3]}};
  recorder.update(racer,13);
  const replay=new GhostRecorder(storage,dry);
  assert.deepEqual(replay.reference,recorder.best);
  assert.equal(sampleGhost(replay.reference,3).z,36);
  assert.equal(replay.reference.time,12);
  for(const key of keys.slice(1))assert.equal(new GhostRecorder(storage,key).reference,null);
  const original=data.get(dry);
  recorder.update(racer,14);
  racer.lap=3;racer.lapStartedAt=21;
  racer.telemetry.lastLap={valid:false,time:8,sectors:[2,2,2,2]};
  recorder.update(racer,21);
  assert.equal(data.get(dry),original);
  assert.equal(recorder.reference.time,12);
});

test('the translucent lap ghost fades around the pack and hides inside any live kart',()=>{
  const pose={x:10,z:20};
  const player={x:10,z:30},rival={x:10,z:17};
  const far=ghostOpacity(pose,[player]);
  const near=ghostOpacity(pose,[player,rival]);
  assert.ok(far>.2 && far<.3 && near>0 && near<far);
  assert.equal(ghostOpacity(pose,[player,{...rival,z:19}]),0);
  assert.equal(ghostOpacity(pose,[pose]),0);
  assert.equal(ghostOpacity(pose,[player,{...rival,disconnected:true}]),far);
});

test('grid review keeps whole valid laps and the previous ghost without overwriting slower targets',()=>{
  const previous={version:1,time:9,sectors:[2,2,2,3],samples:[[0,10,0,0,0],[9,10,0,0,0]]};
  const writes=[];
  const storage={getItem:()=>JSON.stringify(previous),setItem:(_key,value)=>writes.push(JSON.parse(value))};
  const recorder=new GhostRecorder(storage,dry,undefined,true);
  const racer={lap:1,lapStartedAt:0,x:10,z:0,yaw:0,telemetry:{}};
  recorder.update(racer,0);
  for(const [time,valid] of [[8,true],[4,false],[12,true]]){
    racer.z=30;
    recorder.update(racer,racer.lapStartedAt+time/2);
    racer.z=0;
    racer.lap++;
    racer.lapStartedAt+=time;
    racer.finished=racer.lap>3;
    racer.telemetry.lastLap={time,sectors:[time/4,time/4,time/4,time/4],valid};
    recorder.update(racer,racer.lapStartedAt);
  }
  assert.deepEqual(recorder.review.map(e=>[e.lap,e.ghost.time]),[[0,9],[1,8],[3,12]]);
  assert.deepEqual(recorder.review[0].ghost,previous);
  assert.equal(recorder.review[1].ghost,recorder.best);
  assert.deepEqual(recorder.review[2].ghost.samples.map(p=>p[0]),[0,6,12]);
  assert.deepEqual(writes,[recorder.best]);
  assert.equal(new GhostRecorder(storage,dry).review,undefined);
});

test('a complete local three-lap race exposes exact fixed-clock replays through the final crossing',async()=>{
  const {makeTrack,createRacer,stepRace,STEP}=await import('../webapp/src/games/kartroyale/simulation.mjs');
  const circuit=makeTrack('tirana-prokop-mima');
  const grid=Array.from({length:6},(_,i)=>createRacer(circuit,'kart'+i,'Driver '+i,i,true));
  const me=grid[0];
  const recorder=new GhostRecorder(undefined,raceGhostKey(circuit,me.kartId,false),undefined,true);
  for(let time=STEP;time<500&&!me.finished;time+=STEP){
    stepRace(grid,circuit,STEP,time,'pro',{localTrackRivals:true,localSteeringPolish:true});
    recorder.update(me,time);
  }
  assert.ok(me.finished);
  assert.equal(recorder.review.length,3);
  assert.equal(recorder.review.at(-1).ghost.time,me.telemetry.lastLap.time);
  for(const {ghost} of recorder.review){
    assert.equal(ghost.samples[0][0],0);
    assert.equal(ghost.samples.at(-1)[0],ghost.time);
    assert.ok(ghost.samples.every((p,i)=>i===0||p[0]>ghost.samples[i-1][0]));
  }
});

test('a legacy record without a complete fourth sector stays out of the review',()=>{
  const prior={version:1,time:10,sectors:[5,4,1,.01],samples:[[0,0,0,0,0],[10,0,0,0,0]]};
  const storage={getItem:()=>JSON.stringify(prior)};
  const recorder=new GhostRecorder(storage,dry,undefined,true);
  assert.equal(recorder.reference.time,10);
  assert.deepEqual(recorder.review,[]);
});
