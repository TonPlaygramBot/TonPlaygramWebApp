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
