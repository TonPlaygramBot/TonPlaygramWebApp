import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STEP,aiInput,createRacer,nearestPoint,stepRace} from './legacySimulation.mjs';
import {footprintRadius} from './collisions.mjs';
import {circuitDistance,sampleCircuitDistance,cornerSpeedLimit} from './circuitMetrics.mjs';
import {rivalPace} from './rivalPace.mjs';

const options={localTrackRivals:true,localSteeringPolish:true};
const points=[];
for(let i=0;i<100;i++)points.push({x:0,z:i,yaw:0});
for(let i=0;i<100;i++)points.push({x:i,z:100,yaw:Math.PI/2});
for(let i=0;i<100;i++)points.push({x:100,z:100-i,yaw:Math.PI});
for(let i=0;i<100;i++)points.push({x:100-i,z:0,yaw:-Math.PI/2});
const course={id:'test-circuit',width:6.2,length:400,points};
function driver(id,z,speed=0,x=0){
 const ai=id==='ai-1';
 const r=createRacer(course,id,id,ai?1:0,ai,{index:z,x,z,yaw:0});
 return Object.assign(r,{speed,lap:1,nextGate:1,gates:1,progress:z/400});
}
function advance(pack,tick,track=course){
 stepRace(pack,track,STEP,5+tick*STEP,'pro',options);
}

test('a committed aim lane is not clearance to boost into the kart ahead',()=>{
 const me=driver('ai-1',25,12),player=driver('you',35);
 Object.assign(me,{aiLane:1.9,aiPassLane:1.9,aiPassUntil:6});
 const control=aiInput(me,course,5,'pro',[me,player],options);
 assert.equal(control.boost,false);
 assert.equal(control.brake,true);
 assert.equal(control.throttle,false);
 assert.ok(control.steer>0);
 // The new line is local to circuit rivals. Existing remote policies stay unchanged.
 const remote={...me,id:'online-bot'};
 assert.deepEqual(aiInput(remote,course,5,'pro',[remote,player],options),
   aiInput(remote,course,5,'pro',[remote,player]));
});

test('a boxed-in driver makes a run-up using the pedals and passes without teleporting or moving the player',()=>{
 const me=driver('ai-1',25),player=driver('you',29);
 let lowest=me.z;
 for(let tick=1;tick<=240;tick++){
  const {x,z}=me;
  advance([me,player],tick);
  assert.ok(Math.hypot(me.x-x,me.z-z)<.65);
  assert.ok(me.recoveryAt<0);
  assert.deepEqual([me.gates,me.nextGate,me.lap],[1,1,1]);
  lowest=Math.min(lowest,me.z);
 }
 assert.ok(lowest<22&&lowest>18);
 assert.ok(me.z>player.z+4);
 assert.deepEqual([player.x,player.z,player.speed,me.impactId,player.impactId],[0,29,0,0,0]);
});

test('rear traffic prevents reverse and a new arrival interrupts it before contact',()=>{
 const me=driver('ai-1',25),player=driver('you',29);
 const rear=driver('closing',5,24);
 me.aiStuckTime=1;
 const choose=()=>aiInput(me,course,5,'pro',[me,player,rear],options);
 assert.notEqual(choose().reverse,true);
 advance([me,player],1);
 assert.ok(me.speed<0);
 assert.equal(choose().brake,true);
 advance([me,player,rear],2);
 assert.equal(me.speed,0);
 assert.equal(me.reversing,false);
});

test('the passing side switches for occupied space and stays clear of the closing driver',()=>{
 const me=driver('ai-1',25,12),player=driver('you',35);
 const rear=driver('rear',17,24,-2.1);
 const control=aiInput(me,course,5,'pro',[me,player,rear],options);
 assert.ok(control.aiPassLane< -1.7);
 assert.ok(control.steer<0);
 assert.equal(control.boost,false);
});

test('when both sides close the driver waits, then passes once the lane opens',()=>{
 // This section is clear of pickups so that only chassis contacts count.
 const me=driver('ai-1',50,10),player=driver('you',60);
 const left=driver('left',60,0,2),right=driver('right',60,0,-2);
 Object.assign(me,{aiLane:1.9,aiPassLane:1.9,aiPassUntil:6});
 for(let tick=1;tick<=120;tick++)advance([me,player,left,right],tick);
 assert.ok(me.speed<1&&me.z<56&&Math.abs(me.x)<.05);
 assert.ok(me.impactId===0&&player.impactId===0);
 for(let tick=121;tick<=390;tick++)advance([me,player],tick);
 assert.ok(me.z>player.z+3&&me.recoveryAt<0);
 assert.equal(player.z,60);
});

test('a clear lane on a parallel section, the launch grid and ordinary traffic keep standard planning',()=>{
 const me=driver('ai-1',25,12),player=driver('you',35);
 const control=(lead,time=5)=>aiInput(me,course,time,'pro',[me,lead],options);
 const atLaunch=control(player,0);
 assert.ok(Math.abs(atLaunch.aiLane)<.3);
 for(const lead of [{...player,index:212},{...player,groundY:6}]){
  const ordinary=control(lead);
  assert.equal(ordinary.aiPassUntil,atLaunch.aiPassUntil+5);
  assert.equal(ordinary.aiLane,atLaunch.aiLane);
  assert.equal(ordinary.steer,atLaunch.steer);
 }
 assert.deepEqual(control({...player,speed:16}),control({...player,speed:16},0));
});

// Pick a straight from the actual route geometry for each event. Include
// ramps, road undulations and boost pads exactly as the race runs them.
function approach(track){
 let best=-Infinity,at;
 for(let i=0;i<track.length;i+=2){
  const p=sampleCircuitDistance(track,i),width=track.points[p.index].width??track.width;
  const turn=sampleCircuitDistance(track,i+30).yaw-p.yaw;
  const score=cornerSpeedLimit(track,p,40)*.25+Math.min(8,width)-Math.abs(Math.sin(turn))*4;
  if(score>best){at=i;best=score;}
 }
 return at;
}

test('each local rival can clear a stopped driver on every mapped circuit',async()=>{
 const {TRACKS,makeTrack}=await import('./simulation.mjs');
 for(const {id} of TRACKS){
  const track=makeTrack(id),at=approach(track);
  const start=sampleCircuitDistance(track,at),ahead=sampleCircuitDistance(track,at+10);
  for(let slot=1;slot<=5;slot++){
   const me=createRacer(track,'ai-'+slot,'AI',slot,true,start);
   const player=createRacer(track,'you','Driver',0,false,ahead);
   me.speed=10;
   let distance=0;
   for(let tick=1;tick<180&&distance<=3;tick++){
    advance([me,player],tick,track);
    distance=(me.x-ahead.x)*Math.sin(ahead.yaw)+(me.z-ahead.z)*Math.cos(ahead.yaw);
   }
   const msg=id+' slot '+slot;
   assert.ok(distance>3,msg);
   assert.ok(me.recoveryAt<0,msg);
   assert.ok(Math.hypot(player.x-ahead.x,player.z-ahead.z)<.02,msg);
   assert.equal(me.impactId+player.impactId,0,msg);
  }
 }
});

test('all five rivals leave room for a stationary driver on mapped bends in either direction',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 // Approach distances from the start line. Each road changes heading by
 // more than six degrees between the rival and the stopped driver.
 const bends={
  'sulejman-delvina':[112,156,604,626,900,922],
  'kavaja-center':[370,566,602],
  'riza-abazi':[152],
  'sadik-petrela':[304,552,682,888,916],
  nesheraku:[710,1018],
  'kastriot-feska':[264],
  'andrea-kushi':[460,484,602,630,662,1600],
  'pese-maji':[1610],
  'vangjel-noti':[886,1084,1120,1142],
  'don-bosko':[314]
 };
 for(const [name,starts] of Object.entries(bends)){
  const track=makeTrack('tirana-'+name);
  for(const at of starts){
   const start=sampleCircuitDistance(track,at),ahead=sampleCircuitDistance(track,at+10);
   assert.ok(Math.cos(ahead.yaw-start.yaw)<.994);
   for(let slot=1;slot<=5;slot++){
    const msg=name+' at '+at+' m, slot '+slot;
    const me=createRacer(track,'ai-'+slot,'AI',slot,true,start);
    const player=createRacer(track,'you','Driver',0,false,ahead);
    me.speed=10;
    let gap=-10;
    for(let tick=1;tick<=180&&gap<4;tick++){
     advance([me,player],tick,track);
     const n=nearestPoint(track,me.x,me.z,me.index);
     gap=circuitDistance(track,n)-ahead.distance;
     const dx=me.x-player.x,dz=me.z-player.z,d=Math.hypot(dx,dz);
     const reach=footprintRadius(me,dx/d,dz/d)+footprintRadius(player,dx/d,dz/d);
     assert.ok(d>reach+.05,msg+' crowded the driver');
     const tyre=footprintRadius(me,Math.cos(n.yaw),-Math.sin(n.yaw));
     assert.ok(n.distance+tyre<n.width/2-.005,msg+' touched the barrier');
    }
    assert.ok(gap>=4&&me.recoveryAt<0,msg+' failed to drive clear');
    assert.equal(me.impactId+player.impactId,0,msg);
    assert.deepEqual([player.x,player.z,player.speed],[ahead.x,ahead.z,0],msg);
   }
  }
 }
});

test('a queue across a bend reserves both sides until a passing lane opens',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 const track=makeTrack('tirana-sadik-petrela');
 const start=sampleCircuitDistance(track,304),ahead=sampleCircuitDistance(track,314);
 const me=createRacer(track,'ai-1','AI',1,true,start);
 me.speed=10;
 const waiting=lane=>createRacer(track,'driver'+lane,'Driver',0,false,{
  ...ahead,x:ahead.x-lane*Math.cos(ahead.yaw),z:ahead.z+lane*Math.sin(ahead.yaw)
 });
 const centre=waiting(0),left=waiting(2.05),right=waiting(-2.05);
 const choose=(...traffic)=>aiInput(me,track,5,'pro',[me,centre,...traffic],options);
 const full=choose(left,right);
 assert.ok(full.brake&&!full.boost&&Math.abs(full.aiPassLane)<.01);
 assert.ok(choose(left).aiPassLane< -1.7);
 assert.ok(choose(right).aiPassLane>1.7);
});

test('nearby moving traffic reserves the wide approach without changing the braking limit',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 const track=makeTrack('tirana-prokop-mima');
 for(const at of [335,364]){
  const start=sampleCircuitDistance(track,at);
  const me=createRacer(track,'ai-1','AI',1,true,start);
  const rear=createRacer(track,'you','Driver',0,false,sampleCircuitDistance(track,at-8));
  rear.speed=25;
  const pace=()=>rivalPace(track,start,me,'inside',[me,rear]);
  const occupied=pace();
  rear.disconnected=true;
  const clear=pace();
  assert.equal(occupied.speed,clear.speed);
  if(at===335)assert.ok(Math.abs(clear.lane)>Math.abs(occupied.lane)+1);
  else assert.deepEqual([occupied.sharpEntry,clear.sharpEntry],[false,true]);
 }
});

test('local rivals can clear the acute Prokop Mima junction from the grid without touching a barrier',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 const track=makeTrack('tirana-prokop-mima');
 for(let slot=1;slot<=5;slot++){
  const me=createRacer(track,'ai-'+slot,'AI',slot,true);
  // The turn at 375 m used to catch four of the five steering setups.
  for(let tick=1;tick<=18/STEP&&me.progress*track.length<420;tick++){
   stepRace([me],track,STEP,tick*STEP,'pro',options);
   const n=nearestPoint(track,me.x,me.z,me.index);
   const tyre=footprintRadius(me,Math.cos(n.yaw),-Math.sin(n.yaw));
   assert.ok(n.distance+tyre<n.width/2-.005,me.id+' touched the barrier');
  }
  assert.ok(me.progress*track.length>=420&&me.recoveryAt<0,me.id+' missed the exit');
  assert.equal(me.impactId,0);
 }
});

test('rivals arriving at 30 m/s leave room for a stopped kart beyond a tight corner',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 // Kastriot Feska has an isolated junction. Riza Abazi doubles back on
 // itself, so the approach must still follow both legs of the hairpin.
 for(const [id,at] of [['tirana-kastriot-feska',274],['tirana-riza-abazi',162]]){
  const track=makeTrack(id),ahead=sampleCircuitDistance(track,at);
  for(const distance of [40,70])for(let slot=1;slot<=5;slot++){
   const msg=id+' slot '+slot+' from '+distance+' m';
   const start=sampleCircuitDistance(track,at-distance);
   const me=createRacer(track,'ai-'+slot,'AI',slot,true,start);
   const player=createRacer(track,'you','Driver',0,false,ahead);
   me.speed=30;
   let gap=-distance;
   for(let tick=1;tick<=6/STEP&&gap<=4;tick++){
    advance([me,player],tick,track);
    const n=nearestPoint(track,me.x,me.z,me.index);
    gap=circuitDistance(track,n)-at;
    const dx=me.x-player.x,dz=me.z-player.z,d=Math.hypot(dx,dz);
    const reach=footprintRadius(me,dx/d,dz/d)+footprintRadius(player,dx/d,dz/d);
    assert.ok(d>reach+.05,msg+' crowded the driver');
    if(id==='tirana-kastriot-feska'){
     const tyre=footprintRadius(me,Math.cos(n.yaw),-Math.sin(n.yaw));
     assert.ok(n.distance+tyre<n.width/2-.005,msg+' touched the barrier');
    }
   }
   assert.ok(gap>4&&me.recoveryAt<0,msg+' failed to drive clear');
   assert.deepEqual([player.x,player.z,player.speed,player.impactId],[ahead.x,ahead.z,0,0],msg);
  }
 }
});

test('a moving pass keeps braking until the chassis clears the leader and respects closing traffic',()=>{
 const me=driver('ai-1',25,25),player=driver('you',33,12);
 Object.assign(me,{aiLane:1.9,aiPassLane:1.9,aiPassUntil:6});
 const choice=aiInput(me,course,5,'pro',[me,player],options);
 assert.equal(choice.brake,true);
 assert.equal(choice.boost,false);
 assert.ok(choice.steer>0);
 Object.assign(me,{aiLane:0,aiPassUntil:0});
 const rear=driver('closing',17,40,-2);
 const blocked=aiInput(me,course,5,'pro',[me,player,rear],options);
 assert.ok(blocked.aiPassLane< -1.7);
 assert.equal(blocked.brake,true);
 assert.equal(blocked.boost,false);
});

test('all five local rivals can pass a moving kart on mapped 6.2 m streets',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 // Straight sections measured in metres from each start. The widest
 // rivals (slots 3 and 5) used to brake indefinitely beside the leader.
 for(const [id,at] of [['tirana-sulejman-delvina',994],['tirana-riza-abazi',458],
   ['tirana-brryli',576],['tirana-kastriot-feska',502]]){
  const track=makeTrack(id),start=sampleCircuitDistance(track,at),ahead=sampleCircuitDistance(track,at+13);
  assert.equal(track.points[start.index].width,6.2);
  for(let slot=1;slot<=5;slot++){
   const me=createRacer(track,'ai-'+slot,'AI',slot,true,start);
   const player=createRacer(track,'you','Driver',0,false,ahead);
   me.speed=25;player.speed=12;
   let distance=-13,closest=Infinity;
   for(let tick=1;tick<=150&&distance<=3;tick++){
    player.input={throttle:player.speed<12};
    advance([me,player],tick,track);
    const dx=me.x-player.x,dz=me.z-player.z;
    distance=dx*Math.sin(start.yaw)+dz*Math.cos(start.yaw);
    closest=Math.min(closest,Math.hypot(dx,dz));
   }
   const msg=id+' slot '+slot;
   assert.ok(distance>3,msg+' stayed behind');
   assert.ok(closest>(me.bodyWidth+player.bodyWidth)/2+.2,msg+' squeezed the driver');
   assert.equal(me.impactId+player.impactId,0,msg);
   assert.ok(me.recoveryAt<0&&player.recoveryAt<0,msg);
  }
 }
});

test('rivals straighten for mapped jumps and defer late passes until they land',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 // A slow kart reaches the deck first. Check both a full run-up and
 // an approach six metres nearer the lip, with insufficient turn-in.
 for(const [id,at] of [['tirana-sadik-petrela',78],['tirana-nesheraku',1838]]){
  let passed=0;
  const track=makeTrack(id);
  for(const late of [false,true])for(let slot=1;slot<=5;slot++){
   const msg=id+' slot '+slot+(late?' short approach':'');
   const start=sampleCircuitDistance(track,at+(late?6:0));
   const me=createRacer(track,'ai-'+slot,'AI',slot,true,start);
   const player=createRacer(track,'you','Driver',0,false,sampleCircuitDistance(track,start.distance+13));
   me.speed=25;player.speed=12;
   let launched=false,landed=false,clear=false;
   for(let tick=1;tick<=150;tick++){
    player.input={throttle:player.speed<12};
    advance([me,player],tick,track);
    const n=nearestPoint(track,me.x,me.z,me.index);
    const tyre=footprintRadius(me,Math.cos(n.yaw),-Math.sin(n.yaw));
    assert.ok(n.distance+tyre<n.width/2-.05,msg+' touched the barrier');
    assert.ok(Math.hypot(me.x-player.x,me.z-player.z)>1.7,msg+' crowded the driver');
    if(me.airborne&&!launched){
     launched=true;
     assert.ok(Math.abs(Math.sin(me.velocityYaw-n.yaw))<.04,msg+' launched sideways');
     if(late)assert.ok(Math.abs(n.lane)<.3,msg+' pulled out too late');
    }
    if(launched&&!me.airborne)landed=true;
    clear||=(me.x-player.x)*Math.sin(start.yaw)+(me.z-player.z)*Math.cos(start.yaw)>3;
   }
   assert.ok(launched&&landed&&me.recoveryAt<0,msg);
   assert.equal(me.impactId,0,msg);
   if(!late&&clear)passed++;
  }
  assert.ok(passed>=3,id+' should still allow clean overtakes');
 }
});

test('a gentle bend does not send passing rivals weaving behind a steady driver',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 // Both directions of curvature. The two karts start parallel, but the
 // leader holding a steady heading occupies one side as the road turns.
 for(const [id,at,side] of [['tirana-don-bosko',4,1],['tirana-prokop-mima',488,-1],
   ['tirana-riza-abazi',278,1],['tirana-nesheraku',1136,-1]]){
  const track=makeTrack(id),start=sampleCircuitDistance(track,at),ahead=sampleCircuitDistance(track,at+13);
  for(let slot=1;slot<=5;slot++){
   const msg=id+' slot '+slot;
   const me=createRacer(track,'ai-'+slot,'AI',slot,true,start);
   const player=createRacer(track,'you','Driver',0,false,ahead);
   me.speed=25;player.speed=12;
   const choose=pack=>aiInput(me,track,5,'pro',pack,options);
   assert.ok(choose([me,player]).aiPassLane*side>1.7,msg+' chose the closing side');
   // Yield the preferred side to a faster kart approaching from behind.
   const rear=createRacer(track,'closing','Rival',0,false,sampleCircuitDistance(track,at-8));
   rear.x-=Math.cos(start.yaw)*side*2;rear.z+=Math.sin(start.yaw)*side*2;rear.speed=40;
   assert.ok(choose([me,player,rear]).aiPassLane*side<=0,msg+' cut off the rear kart');
   let gap=-13;
   for(let tick=1;tick<=150&&gap<=3;tick++){
    player.input={throttle:player.speed<12};
    advance([me,player],tick,track);
    const dx=me.x-player.x,dz=me.z-player.z;
    gap=dx*Math.sin(start.yaw)+dz*Math.cos(start.yaw);
    assert.ok(nearestPoint(track,me.x,me.z,me.index).lane*side>-.2,msg+' switched sides');
    assert.ok(Math.hypot(dx,dz)>1.8,msg+' squeezed the driver');
   }
   assert.ok(gap>3&&me.recoveryAt<0,msg);
   assert.equal(me.impactId+player.impactId,0,msg);
  }
 }
});

test('rivals hold tyre clearance through a narrowing after the pass timer expires',async()=>{
 const {makeTrack}=await import('./simulation.mjs');
 // Both stretches narrow to 5.89 m as the karts draw level. Check
 // actual chassis clearance, including light rubs below the impact cue.
 for(const [id,at] of [['tirana-myslym-shyri',916],['tirana-don-bosko',390]]){
  const track=makeTrack(id),start=sampleCircuitDistance(track,at),ahead=sampleCircuitDistance(track,at+17);
  for(let slot=1;slot<=5;slot++){
   const msg=id+' slot '+slot;
   const me=createRacer(track,'ai-'+slot,'AI',slot,true,start);
   const player=createRacer(track,'you','Driver',0,false,ahead);
   me.speed=30;player.speed=16;
   let gap=-17;
   for(let tick=1;tick<=165&&gap<=3;tick++){
    player.input={throttle:player.speed<16};
    advance([me,player],tick,track);
    const dx=me.x-player.x,dz=me.z-player.z,d=Math.hypot(dx,dz);
    gap=dx*Math.sin(start.yaw)+dz*Math.cos(start.yaw);
    const reach=footprintRadius(me,dx/d,dz/d)+footprintRadius(player,dx/d,dz/d);
    assert.ok(d>reach+.05,msg+' touched the driver');
    const n=nearestPoint(track,me.x,me.z,me.index);
    assert.ok(n.distance+footprintRadius(me,Math.cos(n.yaw),-Math.sin(n.yaw))<n.width/2-.1,msg+' brushed the kerb');
    assert.ok(me.speed>12,msg+' stopped alongside the driver');
   }
   assert.ok(gap>3&&me.recoveryAt<0,msg);
   assert.equal(me.impactId+player.impactId,0,msg);
  }
 }
});

test('a recently committed rival matches pace only when the tyres and the adjacent lane stay clear',()=>{
 const track={...course,width:5.89};
 const me=driver('ai-1',25,16,-1.67),player=driver('you',26,16);
 Object.assign(me,{aiLane:1.75,aiPassLane:1.75,aiPassUntil:4.9});
 const choose=(traffic,time=5)=>aiInput(me,track,time,'pro',[me,...traffic],options);
 const steady=choose([player]);
 assert.deepEqual([steady.brake,steady.throttle,steady.boost],[false,false,false]);
 assert.ok(steady.aiPassLane>1.75&&steady.steer>0);
 assert.equal(choose([player],8).brake,true,'an old pass does not change ordinary braking');
 assert.equal(choose([player,driver('closing',17,34,-2)]).brake,true,'another kart needs the gap');
 assert.equal(choose([{...player,velocityYaw:-.035}]).brake,true,'driver is moving across');
 assert.equal(choose([{...player,speed:12}]).brake,true,'driver is slowing');
 assert.equal(aiInput(me,track,5,'pro',[me,player]).brake,true,'online policy is unchanged');
 me.velocityYaw=.04;
 assert.equal(choose([player]).brake,true,'the rival is drifting inward');
});
