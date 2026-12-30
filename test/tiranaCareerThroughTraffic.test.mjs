import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {VERIFIED_SIGNALS, signalPhase} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import {lanePoint, trafficDecision, updateTraffic} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';

function approach([from,to,lane],remaining=12) {
  const a=WORLD.graph.nodes[from],b=WORLD.graph.nodes[to];
  const len=Math.hypot(a[0]-b[0],a[1]-b[1]);
  const edge={from,to,len,lane};
  const origin=lanePoint(edge,1-remaining/len);
  const heading=Math.atan2(a[0]-b[0],a[1]-b[1]);
  return {...origin,heading,id:'ego',model:'sedan',cruise:8,speed:8,
    vx:-8*Math.sin(heading),vz:-8*Math.cos(heading),node:from,next:to,seed:1,npcDriver:true};
}

function scene(car,far=false) {
  return {elapsed:0,cars:[],units:[],traffic:[car],npcs:[],
    players:far?{local:{x:0,z:10000}}:{}};
}

function advance(state,dt) {
  state.elapsed+=dt;
  updateTraffic(state,dt,()=>assert.fail('unexpected collision'));
}

test('uninterrupted mapped lanes preserve travel through survey points at both traffic update rates',()=>{
  // Rruga Urani Pano, Dëshmorët e Kombit, Bajram Curri and one-way Selim Brahja.
  for(const route of [[73,2454,1.65,2455],[205,206,1.65,181],[1352,1353,1.65,28],[17997,17998,0,17999]]){
    const distances=[];
    for(const dt of [.05,.2]){
      const car=approach(route),state=scene(car,dt===.2);
      let distance=0;
      for(let i=0;i<3/dt;i++){
        const {x,z}=car;
        advance(state,dt);
        const moved=Math.hypot(car.x-x,car.z-z);
        assert.ok(moved>7.8*dt && moved<8.01*dt,'no stalled frame or position snap at '+route[1]);
        assert.ok(Math.abs(Math.hypot(car.vx,car.vz)*dt-moved)<1e-8);
        distance+=moved;
      }
      assert.deepEqual([car.node,car.next],[route[1],route[3]]);
      assert.equal(car.seed,1015568748,'preserve the deterministic route choice sequence');
      assert.ok(distance>23.9 && distance<=24.001);
      distances.push(distance);
    }
    assert.ok(Math.abs(distances[0]-distances[1])<.02);
  }
});

test('on a continuation, the lane follower still yields to a stationary vehicle across the node',()=>{
  const route=[17997,17998,0],car=approach(route),state=scene(car);
  const next=approach(route,-4);
  state.cars.push({...next,id:'parked',speed:0,vx:0,vz:0,npcDriver:false});
  for(let i=0;i<100;i++)advance(state,.05);
  assert.ok(car.speed<.1);
  assert.equal(car.node,route[0]);
  assert.ok(Math.hypot(car.x-next.x,car.z-next.z)>5.7);
});

test('crossing a zero-distance node stays finite and a real branching junction retains its approach cap',()=>{
  const edge=[17997,17998,0];
  const atNode=approach(edge,0);
  advance(scene(atNode),.05);
  assert.equal(atNode.next,17999);
  assert.ok([atNode.x,atNode.z,atNode.heading,atNode.vx,atNode.vz].every(Number.isFinite));
  const branch=approach([53858,4042,6.2*.24],7);
  advance(scene(branch),.05);
  assert.ok(branch.speed<8 && branch.braking);
});

test('Ali Demi red light still limits civilian cruise behind a moving leader',()=>{
  const signal=VERIFIED_SIGNALS.find(s=>s.id==='node/1841668967');
  const now=11.5+(signal.axis===0?0:12)-signal.junction*1.7+3200;
  assert.equal(signalPhase(signal,now),'red');
  const at=(id,d)=>({id,x:signal.x+Math.sin(signal.yaw)*d,z:signal.z+Math.cos(signal.yaw)*d,
    heading:signal.yaw,speed:10,cruise:11,model:'sedan',npcDriver:true});
  const car=at('ego',18),lead=at('leader',5);
  const red=trafficDecision(car,[],[],now,true,true);
  const following=trafficDecision(car,[lead],[],now,true,true);
  assert.equal(red.reason,'signal');
  assert.equal(following.reason,'vehicle');
  assert.ok(following.gap<red.gap);
  assert.equal(following.target,red.target);
  assert.ok(following.target<trafficDecision(car,[lead],[],now,true).target);
});

test('live Career anticipates a pedestrian behind a moving queue without mistaking the leader for a wall',()=>{
  function run(withWalker){
    const route=[17997,17998,0],car=approach(route,30),state=scene(car);
    // Two 5.22 m sedans separated by 16 m centre-to-centre leave room
    // to follow without braking. The pedestrian is 4 m past the leader.
    const leader={...approach(route,14),id:'leader'};
    state.cars.push(leader);
    if(withWalker)state.npcs.push({...approach(route,10),id:'person',motion:'idle',health:100,vx:0,vz:0,speed:0});
    advance(state,.05);
    return car;
  }
  const clear=run(false),crossing=run(true);
  assert.equal(crossing.awareness.reason,'vehicle');
  assert.ok(Math.abs(crossing.awareness.gap-clear.awareness.gap-(clear.speed-crossing.speed)*.05)<1e-8);
  assert.ok(crossing.awareness.target<clear.awareness.target);
  assert.ok(!clear.braking && crossing.speed<clear.speed && crossing.braking);
});

test('a stopped queue beyond the moving leader is respected independent of grid order',()=>{
  const route=[17997,17998,0];
  const ego=approach(route,30);
  const leader={...approach(route,15),id:'lead'};
  const stopped={...approach(route,9),id:'queue',speed:0,vx:0,vz:0};
  const decide=vehicles=>trafficDecision(ego,vehicles,[],0,true,true);
  const nearest=decide([leader]),stationary=decide([stopped]),both=decide([leader,stopped]);
  assert.deepEqual(both,decide([stopped,leader]));
  assert.equal(both.gap,nearest.gap);
  assert.ok(both.target<nearest.target);
  assert.equal(both.target,stationary.target);
});

test('Career cars follow short map subdivisions without braking and stopping on a straight road',()=>{
  // Actual consecutive edges in Rruga Asim Zeneli, Dëshmorët e Kombit
  // and Rruga e Durrësit. At least one successor is shorter than 24 m.
  for(const [route,minimum] of [
    [[89,90,.744,91],7.35],
    [[1311,1312,1.65,1313],7.9],
    [[1224,1225,1.488,1226],7.9]
  ]){
    const distances=[];
    for(const dt of [.05,.2]){
      const car=approach(route,7),state={...scene(car,dt===.2),mode:'solo'};
      let distance=0;
      for(let i=0;i<Math.round(2/dt);i++){
        const {x,z}=car;
        advance(state,dt);
        const move=Math.hypot(car.x-x,car.z-z);
        assert.ok(move>minimum*dt && move<8.01*dt,'no survey-node stall: '+route[1]);
        assert.ok(Math.abs(Math.hypot(car.vx,car.vz)*dt-move)<1e-8);
        distance+=move;
      }
      assert.notEqual(car.node,route[0]);
      distances.push(distance);
    }
    assert.ok(Math.abs(distances[0]-distances[1])<.09);
  }
});

test('short-edge continuity yields to a real obstacle before the node',()=>{
  const route=[1224,1225,1.488], car=approach(route,13);
  const state={...scene(car),mode:'solo'};
  const obstacle={...approach(route,-3),id:'parked',speed:0,vx:0,vz:0,npcDriver:false};
  state.cars.push(obstacle);
  for(let i=0;i<100;i++)advance(state,.05);
  assert.equal(car.node,route[0]);
  assert.ok(car.speed<.1);
  assert.ok(Math.hypot(car.x-obstacle.x,car.z-obstacle.z)>5.6);
});

test('Career drivers steer through shallow bends without a stopped tick at either update rate',()=>{
  // Luigj Gurakuqi, Elbasanit and both directions on Pandi Dardha.
  for(const route of [[515,516,1.65,517],[747,1251,1.488,1252],[3876,3877,1.488,3878],[3878,3877,1.488,3876]]){
    const distances=[];
    for(const dt of [.05,.2]){
      const car=approach(route,10),state={...scene(car,dt===.2),mode:'solo'};
      const exit=approach([route[1],route[3],route[2]]);
      const direction=Math.sign(Math.sin(exit.heading-car.heading));
      let preview=false,distance=0;
      for(let i=0;i<Math.round(2.4/dt);i++){
        const {x,z}=car;
        advance(state,dt);
        const move=Math.hypot(car.x-x,car.z-z);
        assert.ok(move>6.6*dt&&move<=8.01*dt,'continuous travel at '+route[1]);
        assert.ok(Math.abs(car.yawRate)<.32,'no sudden turn at '+route[1]);
        if(car.node===route[0]&&car.steering*direction<-.005)preview=true;
        distance+=move;
      }
      assert.ok(preview,'front wheels start turning before '+route[1]);
      assert.deepEqual([car.node,car.next,car.seed],[route[1],route[3],1015568748]);
      assert.ok(Math.cos(car.heading-exit.heading)>.9999);
      distances.push(distance);
    }
    assert.ok(Math.abs(distances[0]-distances[1])<.25);
  }
});

test('a queue or a walker just beyond the bend still stops Career traffic',()=>{
  const route=[3876,3877,1.488],exit=[3877,3878,1.488];
  const [a,b]=exit.map(id=>WORLD.graph.nodes[id]);
  const length=Math.hypot(a[0]-b[0],a[1]-b[1]);
  for(const dt of [.05,.2])for(const walker of [false,true]){
    const car=approach(route,10),state={...scene(car,dt===.2),mode:'solo'};
    const obstacle={...approach(exit,length-3),id:'obstacle',speed:0,vx:0,vz:0,npcDriver:false};
    if(walker)state.npcs.push({...obstacle,health:100,motion:'idle'});
    else state.cars.push(obstacle);
    for(let i=0;i<6/dt;i++)advance(state,dt);
    assert.equal(car.awareness.reason,walker?'pedestrian':'vehicle');
    assert.equal(car.node,route[0]);
    assert.ok(car.speed<.1);
    assert.ok(Math.hypot(car.x-obstacle.x,car.z-obstacle.z)>(walker?5:8));
  }
});

test('Career keeps normal braking at junctions, merges and tighter turns and preserves bus, response and other modes',()=>{
  const simulate=(route,mode,props={})=>{
    const car={...approach(route,7),...props},state={...scene(car),mode};
    const positions=[];
    for(let i=0;i<40;i++){
      advance(state,.05);
      positions.push([car.x,car.z,car.speed]);
    }
    return positions;
  };
  // Pal Hasi has an incoming one-way road. Hamdi Sina turns almost nine degrees.
  for(const route of [[0,2636,1.488],[3801,3802,1.488],[4057,4058,1.488]])
    assert.deepEqual(simulate(route,'solo'),simulate(route,'online'));
  for(const route of [[1224,1225,1.488],[3876,3877,1.488]]){
    for(const actor of [{model:'tirana-bus'},{model:'police',service:'police',responsePhase:'patrol'}])
      assert.deepEqual(simulate(route,'solo',actor),simulate(route,'online',actor));
    assert.notDeepEqual(simulate(route,'solo'),simulate(route,'online'));
  }
});

test('Career weather eases traffic into longer queues without changing the fleet, route or stop authority',()=>{
  const lane=[205,206,1.65];
  const car=approach(lane),lead={...approach(lane,-5),id:'ahead',speed:5,
    vx:-5*Math.sin(car.heading),vz:-5*Math.cos(car.heading)};
  const drive=(weather,actor=car,others=[lead],mode='solo')=>
    trafficDecision(actor,others,[],0,true,true,mode,weather);
  const dry=drive(),rain=drive({rain:1});
  assert.equal(dry.reason,'vehicle');
  assert.equal(rain.gap,dry.gap);
  assert.ok(rain.target<dry.target);
  assert.deepEqual(drive({rain:0}),dry);
  assert.deepEqual(drive({rain:1},car,[lead],'online'),dry);
  assert.deepEqual(drive({rain:1},{...car,service:'ambulance'}),dry);
  for(const weather of [{rain:1},{snow:.65},{hail:.8}]){
    const state=Object.assign(scene(approach(lane)),{mode:'solo',careerWeather:weather});
    const ego=state.traffic[0];
    advance(state,.05);
    assert.ok(ego.speed<8&&ego.speed>7.5);
    for(let i=0;i<18;i++)advance(state,.05);
    assert.ok(ego.speed<=6.1);
    assert.equal(ego.cruise,8);
    assert.equal(state.traffic.length,1);
    state.careerWeather=undefined;
    for(let i=0;i<30;i++)advance(state,.05);
    assert.ok(Math.abs(ego.speed-8)<.001);
    assert.equal(ego.next,181);
  }
});
