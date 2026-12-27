import assert from 'node:assert/strict';
import test from 'node:test';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {applyCityTraffic,openCityEvents,marchDistance} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {updateObstacles} from '../webapp/src/games/tiranastreets-november/revolucion/streetObstacles.mjs';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {updateTraffic,lanePoint,vehicleSize} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {directTraffic} from '../webapp/src/games/tiranastreets-november/shared/junctionControl.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets-november/shared/streetSafety.mjs';
import {trafficDiversions,openExits,setTrafficDiversions} from '../webapp/src/games/tiranastreets-november/shared/trafficDiversions.mjs';
import {pedestrianIntent} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';

const events=openCityEvents(5040000);
const state=()=>({mode:'solo',elapsed:0,npcs:[],cars:[],units:[],traffic:[],players:{}});
const advance=(s,n=1)=>{
  for(let i=0;i<n;i++) {
    s.elapsed+=.05;
    updateTraffic(s,.05,()=>assert.fail('unexpected impact'));
  }
};

test('all seven streets staff real verges, signal approaching drivers, and release posts independently',()=>{
  const s=state();
  applyCityTraffic(s,events);
  advance(s);
  assert.equal(s.npcs.length,14);
  const posts=[...s.npcs];
  for (const e of events) {
    const officers=posts.filter(n=>n.diversion.district===e.district);
    assert.equal(officers.length,2);
    for (const n of officers) {
      assert.equal(n.forceCharacter,'traffic_officer');
      assert.equal(n.role,'traffic-controller');
      assert.ok(clearStreetPoint(n,.55));
      assert.ok(marchDistance(e,n)>=13);
      const {gate}=n.diversion;
      const car={npcDriver:true,x:gate.x-12*Math.sin(n.heading),z:gate.z-12*Math.cos(n.heading),heading:n.heading+Math.PI};
      directTraffic(n,1,{near:()=>[car]});
      assert.equal(n.anim,'direct');
      directTraffic(n,2,{near:()=>[]});
      assert.equal(n.anim,'signal-stop');
    }
  }
  applyCityTraffic(s,events.map((e,i)=>i ? e : {...e,phase:'recovery'}));
  advance(s);
  assert.deepEqual(s.npcs,posts.filter(n=>n.diversion.district!==events[0].district));
  applyCityTraffic(s,[]);
  assert.equal(s.npcs.length,0);
});

test('a one-way approach is avoided at the last legal turn, respecting bus lanes',()=>{
  // The long final edge crosses both ends of the street. Neither endpoint
  // touches the march, and the short upstream link has no legal return.
  const nodes=[[0,100],[0,75],[0,50],[0,-120],[60,75],[70,75]];
  const links=nodes.map(()=>[]);
  const road=(from,to,busLane=true)=>{
    const a=nodes[from],b=nodes[to];
    const edge={from,to,w:7,len:Math.hypot(b[0]-a[0],b[1]-a[1]),lane:0,busLane};
    links[from].push(edge);
    return edge;
  };
  road(0,1);
  const approach=road(1,2), cross=road(2,3), narrow=road(1,4,false), wide=road(1,5);
  const point=(e,t=1)=>{
    const [x,z]=nodes[e.from], [bx,bz]=nodes[e.to];
    return {x:x+t*(bx-x),z:z+t*(bz-z)};
  };
  const s=state();
  setTrafficDiversions(s,[{district:1,x:0,z:0,s:0,c:1,length:72}]);
  const plan=trafficDiversions(s,{nodes,links},point,()=>true);
  assert.ok(plan.blocked.has(cross) && plan.avoid.has(approach));
  assert.deepEqual(openExits(plan,links[1],0,false),[narrow,wide]);
  assert.deepEqual(openExits(plan,links[1],0,true),[wide]);
});

test('a car already on a Piramida approach brakes outside the crowd and proceeds on reopening',()=>{
  const e=events.find(e=>e.district===1), s=state();
  applyCityTraffic(s,[e]);
  advance(s);
  const [edge]=[...trafficDiversions(s).blocked].find(([edge,t])=>t*edge.len>20);
  const p=lanePoint(edge,0), end=lanePoint(edge);
  const car={...p,id:'test-vehicle',model:'sedan',seed:22,cruise:7,npcDriver:true,driver:null,
    heading:Math.atan2(p.x-end.x,p.z-end.z),node:edge.from,next:edge.to,speed:4};
  s.traffic.push(car);
  applyCityTraffic(s,[e]);
  advance(s,300);
  assert.equal(car.trafficReason,'traffic-officer');
  assert.ok(car.speed<.01 && marchDistance(e,car)>16+vehicleSize(car).length/2);
  const stopped={...car};
  applyCityTraffic(s,[{...e,phase:'recovery'}]);
  advance(s,120);
  assert.ok(Math.hypot(car.x-stopped.x,car.z-stopped.z)>6);
});

test('walkers turn on their existing pavement, glance during a safe rest and run only closer in',()=>{
  const e=events[0],at=x=>toWorld(e.district,{x,z:-30});
  const s=state();
  const n={...at(35),kind:'civilian',motion:'walk',id:'walker',health:100,path:[at(55),at(0)],pathIndex:1,panicUntil:0};
  s.npcs.push(n);
  const intent=()=>pedestrianIntent(n,s,[],[],{roads:[]});
  applyCityTraffic(s,[e]);
  assert.equal(intent().anim,'walk');
  assert.equal(n.pathIndex,0);
  n.restUntil=2;
  assert.ok(Number.isFinite(intent().glance));
  assert.equal(n.behavior,'watch');
  Object.assign(n,at(15));
  applyCityTraffic(s,[e]);
  assert.equal(intent().anim,'run');
  assert.equal(n.pathIndex,0);
  applyCityTraffic(s,[]);
  s.elapsed=4;
  assert.equal(intent().anim,'walk');
});

test('Career opens a wider standoff and only uses a nearby, mapped waste container',()=>{
  for (const e of events) {
    const march=new CareerMarch(e);
    const s=march.state;
    const gap=()=>Math.min(...s.duel.actors.filter(a=>a.side>0).map(a=>a.z))-
      Math.max(...s.duel.actors.filter(a=>a.side<0).map(a=>a.z));
    assert.ok(gap()>6,e.name);
    s.session.director.event='gather';
    for(let i=0;i<20;i++) march.observe(.1,e,false);
    assert.ok(gap()>5,e.name);
    updateObstacles(s,5);
    assert.equal(s.duel.obstacles.length,0);
    if (e.district!==4) {
      assert.equal(s.duel.mappedBins.length,0);
      continue;
    }
    const [bin]=s.duel.mappedBins;
    Object.assign(s.player,{x:bin.x-5,z:bin.z});
    updateObstacles(s,21);
    assert.equal(s.duel.obstacles.length,1);
    const [active]=s.duel.obstacles;
    const fixture=CITY_COMPLETION.fixtures.find(p=>p.id===active.fixture);
    assert.ok(active.active && fixture.kind==='waste_container');
    const p=toWorld(e.district,active);
    assert.ok(Math.hypot(p.x-fixture.x,p.z-fixture.z)<1e-6);
  }
});
