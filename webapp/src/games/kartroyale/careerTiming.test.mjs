import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {careerArchive,careerGhostKey,readCareerGhost,finishCareerTiming} from './careerTiming.mjs';
import {GhostRecorder,raceGhostKey,ghostKey} from './ghostLap.mjs';
import {STREET_CAREER_KEY} from './streetCareer.mjs';

const track={id:'route',width:8,points:[{x:0,z:0},{x:20,z:8}]};
const shelf=()=>{
  const data=new Map([[STREET_CAREER_KEY,'existing save']]);
  return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
};
const make=(lap,sectors)=>{
  const time=sectors.reduce((a,b)=>a+b,0);
  return {lap,ghost:{version:1,time,sectors,samples:[[0,10.9959,9,.3,0],[time,11,9,.31,0]]}};
};
const a=make(1,[4,4,4,4]), b=make(2,[3,4.5,4,3]), c=make(3,[5,3,5,4]);
const result=(recordedLaps=[a,b,c])=>({
  playerId:'you',trackId:track.id,lapGhost:true,recordedLaps,
  racers:[{id:'you',finished:true,finishTime:54,kartId:'apex',
    telemetry:{laps:[a,b,c].map(({ghost})=>({...ghost,valid:true}))}}]
});
const key=careerGhostKey(track,'apex');
const save=(storage,r=result())=>finishCareerTiming(storage,track,'apex',r);

test('Career saves a complete timed lap and highlights the largest sector loss against another complete lap',()=>{
  const store=shelf();
  const report=save(store);
  assert.equal(report.saved,true);
  assert.equal(report.improved,true);
  assert.equal(report.best,b);
  assert.equal(report.other,a);
  assert.deepEqual(report.deltas,[-1,.5,0,-1]);
  assert.equal(report.focus,2);
  assert.equal(readCareerGhost(store,key).time,14.5);
  assert.equal(readCareerGhost(store,key).samples[0][1],11);
  assert.equal(b.ghost.samples[0][1],10.9959,'review retains the actual samples');
  assert.equal(store.getItem(STREET_CAREER_KEY),'existing save');
  for(const other of [ghostKey(track,'apex'),raceGhostKey(track,'apex',false),careerGhostKey(track,'other'),
    careerGhostKey({...track,width:7},'apex'),careerGhostKey({...track,id:'return-route'},'apex')])
    assert.equal(readCareerGhost(store,other),null);
});

test('invalid, abandoned, unauthorised and stale runs leave the old archive untouched',()=>{
  const store=shelf();
  save(store);
  const snapshot=store.getItem(careerArchive);
  for(const flags of [{online:true},{timeTrial:true},{trackId:'foreign'},{lapGhost:false},{racers:[]},{recordedLaps:[]}]){
    assert.equal(save(store,{...result(),...flags}),null);
  }
  for(const flags of [{finished:false},{retired:true},{disconnected:true},{kartId:'other'},{ai:true},{finishTime:Infinity}]){
    const payload=result();
    Object.assign(payload.racers[0],flags);
    assert.equal(save(store,payload),null);
  }
  const malformed=result([make(1,[2,2,2,2]),b,{...c,ghost:{...c.ghost,samples:[]}}]);
  malformed.racers[0].telemetry.laps[1].valid=false;
  assert.equal(save(store,malformed),null);
  const prior={lap:0,ghost:readCareerGhost(store,key)};
  const replay=save(store,result([prior,c,c]));
  assert.equal(replay.improved,false);
  assert.equal(replay.other,prior);
  assert.equal(replay.entries.length,2);
  assert.equal(save(store,result([a])).improved,false,'another tab may have written a faster time');
  assert.equal(store.getItem(careerArchive),snapshot);
});

test('private storage failures retain the review and the bounded archive never evicts a career save',()=>{
  const store=shelf();
  for(const bad of ['{',null,'{}','[null]',JSON.stringify([{key,ghost:{...b.ghost,samples:[[0,0,0,0,0],[14.5,0]]}}])]){
    store.setItem(careerArchive,bad);
    assert.equal(readCareerGhost(store,key),null);
  }
  for(const blocked of [undefined,{getItem(){throw Error()},setItem(){throw Error()}}]){
    const report=save(blocked);
    assert.equal(report.saved,false);
    assert.equal(report.best,b);
  }
  for(let i=0;i<18;i++){
    const id='id'+i;
    finishCareerTiming(store,{...track,id},'apex',{...result(),trackId:id});
  }
  assert.equal(JSON.parse(store.getItem(careerArchive)).length,12);
  assert.ok(readCareerGhost(store,careerGhostKey({...track,id:'id17'},'apex')));
  assert.equal(store.getItem(STREET_CAREER_KEY),'existing save');
});

test('on simulated street, reverse and City Cup grids every legal ghost produces four playable sector starts',async()=>{
  const {makeCareerCourse}=await import('./careerCourses.mjs');
  const {STEP,createRacer,stepRace,aiInput,standings}=await import('./simulation.mjs');
  const {createSectorPractice}=await import('./sectorPractice.mjs');
  const options={localTrackRivals:true,localSteeringPolish:true};
  for(const id of ['cup-llagami','return-tirana-brryli','tirana-myslym-shyri']){
    const course=makeCareerCourse(id);
    const grid=Array.from({length:6},(_,i)=>createRacer(course,i?'ai-'+i:'you','Driver '+i,i,!!i));
    const player=grid[0],storage=shelf(),sessionKey=careerGhostKey(course,player.kartId);
    const recorder=new GhostRecorder(undefined,sessionKey,undefined,true);
    for(let tick=1;tick<=620*60&&!player.finished;tick++){
      const bot={...player,id:'ai-2',slot:2,ai:true};
      player.input=aiInput(bot,course,tick*STEP,'pro',[bot,...grid.slice(1)],options);
      stepRace(grid,course,STEP,tick*STEP,'pro',options);
      recorder.update(player,tick*STEP);
    }
    const report=finishCareerTiming(storage,course,player.kartId,{
      trackId:id,playerId:'you',lapGhost:true,recordedLaps:recorder.review,racers:standings(grid)
    });
    assert.equal(report.entries.length,3);
    const prior=readCareerGhost(storage,sessionKey);
    assert.equal(prior.time,report.best.ghost.time);
    for(const entry of [...report.entries,{lap:0,ghost:prior}])for(let s=1;s<=4;s++){
      const run=createSectorPractice(course,entry,s,player);
      assert.ok(run && run.target===entry.ghost.sectors[s-1],id);
      assert.equal(run.step({recover:true},STEP,STEP),'recovery');
    }
  }
});
