import assert from 'node:assert/strict';
import test from 'node:test';
import {FREE_ROAM, stepState} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {lanePoint, trafficDecision, vehicleSize} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {pedestrianIntent, rememberPedestrianThreat} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';

// A real bus lane on Dëshmorët e Kombit, with a crossing 55 or 70 cm ahead of
// the bumper. Keep just these two actors and the viewer in the live loop.
function crossing(motion, start, fleeing, distant, slope=0) {
  const from=205, to=206, a=WORLD.graph.nodes[from], b=WORLD.graph.nodes[to];
  const len=Math.hypot(a[0]-b[0],a[1]-b[1]), heading=Math.atan2(a[0]-b[0],a[1]-b[1]);
  const origin=lanePoint({from,to,lane:1.65,len},.45);
  const bus={...origin,id:'bus',model:'tirana-bus',node:from,next:to,heading,
    cruise:7,speed:0,vx:0,vz:0,npcDriver:true,busStopAt:100};
  const cos=Math.cos(heading), sin=Math.sin(heading);
  const point=(side,forward=slope?9.7-side*slope:9.55)=>({
    x:origin.x+side*cos-forward*sin, z:origin.z-side*sin-forward*cos
  });
  const n={...point(start),id:'resident',kind:'civilian',motion,health:100,speed:0,
    heading:heading-Math.PI/2-Math.atan(slope),path:[point(-15),point(20)],pathIndex:1,panicUntil:0};
  if(fleeing)rememberPedestrianThreat(n,point(-7),0,3);
  const local={...point(distant?500:25,0),id:'local',health:100,wanted:0,inputAt:-10,lastCrime:-100};
  const state={mode:'solo',phase:'active',missionId:FREE_ROAM.id,elapsed:0,players:{local},
    npcs:[n],traffic:[bus],units:[],cars:[],effects:[],policeVersion:1,dispatchQueue:{}};
  return {bus,n,state,side:()=>(n.x-origin.x)*cos-(n.z-origin.z)*sin};
}

test('a waiting bus lets the rear wheel, fleeing pedestrian and walker at its outer margin clear the lane',()=>{
  for(const hz of [30,60,120])for(const distant of [false,true]){
    for(const [motion,start,fleeing] of [['cycle',-1.2,false],['walk',-1.2,true],['walk',-1.93,false]]){
      const {bus,n,state,side}=crossing(motion,start,fleeing,distant);
      const path=structuredClone(n.path);
      const clear=vehicleSize(bus).width/2+(motion==='cycle'?vehicleSize(n).length/2:.4);
      let moved=false;
      for(let tick=0;tick<6*hz;tick++){
        const before=side();
        stepState(state,1/hz);
        if(side()>before+.001){
          assert.equal(n.anim,motion==='cycle'?'ride':fleeing?'run':'walk');
          moved=true;
        }
        if(bus.speed>0){
          assert.ok(before>=clear,'no acceleration with the rear wheel or walker in the lane');
          break;
        }
      }
      assert.ok(moved && side()>clear && bus.speed>0,'both resume without a deadlock');
      assert.deepEqual(n.path,path);
      assert.equal(n.pathIndex,1);
      assert.equal(n.health,100);
    }
  }
});

const bus={id:'bus',model:'tirana-bus',heading:0,x:0,z:0,speed:0,cruise:7,npcDriver:true};
const rider=(x,z)=>({x,z,id:'cyclist',kind:'civilian',motion:'cycle',health:100,
  speed:0,heading:-Math.PI/2,path:[{x:-10,z},{x:10,z}],pathIndex:1});
const intent=(n,cars,mode='solo')=>pedestrianIntent(n,{mode,elapsed:1,players:{}},
  cars,[n],{roads:[]},[],[],undefined,vehicleSize);

test('cyclists still yield to moving vehicles, a second conflict and actual body overlap',()=>{
  const moving={...bus,vz:-.05};
  const other={...bus,x:5,z:-25,vz:8,heading:Math.PI};
  for(const vehicles of [[moving],[bus,other],[other,bus]]){
    assert.equal(intent(rider(0,-9.55),vehicles).speed,0);
  }
  assert.equal(intent(rider(0,-9.39),[bus]).speed,0);
  // The rider has passed the bus side, but the rear wheel still overlaps.
  assert.equal(intent(rider(2.1,0),[bus]).speed,0);
  assert.equal(intent(rider(2.25,0),[bus]).anim,'ride');
  assert.equal(intent(rider(0,-9.55),[bus],'coop').speed,0);
});

test('only solo traffic includes the bicycle length across the lane and when following it',()=>{
  const decide=(n,mode)=>trafficDecision(bus,[],[n],0,true,true,mode);
  const n=rider(2.1,-9.55);
  assert.equal(decide(n,'solo').target,0);
  assert.equal(decide(n,'coop').target,bus.cruise);
  assert.equal(decide({...n,x:2.5},'solo').target,bus.cruise);
  const ahead={...rider(0,-15),heading:0};
  const extra=decide(ahead,'coop').gap-decide(ahead,'solo').gap;
  assert.ok(Math.abs(extra-(vehicleSize(ahead).length/2-.4))<1e-8);
});

test('an angled crossing clears a waiting bus before its driver moves again',()=>{
  for(const hz of [30,60,120])for(const far of [false,true])for(const motion of ['walk','cycle']){
    const {n,bus,state,side}=crossing(motion,0,false,far,.07);
    const path=structuredClone(n.path);
    const {length,width}=motion==='cycle'?vehicleSize(n):{length:0,width:0};
    const angle=n.heading-bus.heading;
    const wheel=(Math.abs(Math.sin(angle))*length+Math.abs(Math.cos(angle))*width)/2;
    const clear=vehicleSize(bus).width/2+Math.max(.4,wheel);
    for(let i=0;i<4*hz;i++){
      const before=side();
      stepState(state,1/hz);
      if(bus.speed>0){
        assert.ok(before>=clear,'the driver waited for both wheels or the whole person');
        break;
      }
    }
    assert.ok(side()>=clear&&bus.speed>0,'both resume without a deadlock');
    assert.equal(n.health,100);
    assert.deepEqual(n.path,path);
  }
});

function oblique(motion,side,slope=.07,reach=10){
  const n=rider(0,-9.7);
  n.motion=motion;
  n.path=[-reach,reach].map(t=>({x:side*t,z:n.z+slope*t}));
  n.heading=Math.atan2(-side,-slope);
  return n;
}

test('only a complete, clear diagonal past a waiting civilian driver may proceed',()=>{
  for(const motion of ['walk','cycle'])for(const side of [-1,1]){
    const go=(slope=.07,reach=10,vehicles=[bus],mode='solo')=>
      intent(oblique(motion,side,slope,reach),vehicles,mode).speed;
    assert.ok(go()>0);
    assert.equal(go(.2),0,'path clips the front');
    assert.equal(go(.07,1),0,'waypoint still in the lane');
    assert.equal(go(.07,10,[bus],'coop'),0);
    for(const patch of [{vz:-.1},{driver:'local'},{service:'ambulance'},{forceVehicle:'patrol_sedan'},
      {responsePhase:'dispatch'},{model:'police'}]){
      // Compare driver roles with the same physical bumper and body size.
      assert.equal(go(.07,10,[{...bus,...patch,w:2.55,d:18}]),0,JSON.stringify(patch));
    }
    const other={...bus,x:side*2.7,z:-24,heading:Math.PI,vz:8};
    assert.equal(go(.07,10,[bus,other]),0,'a second crossing hazard retains priority');
  }
  // Enough clearance for a person here, but not for an angled front wheel.
  assert.ok(intent(oblique('walk',1,.12),[bus]).speed>0);
  assert.equal(intent(oblique('cycle',1,.12),[bus]).speed,0);
});
