import assert from 'node:assert/strict';
import test from 'node:test';
import {FREE_ROAM,stepState} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {lanePoint,vehicleSeparation} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';

// A parked car blocks the pavement. A second car passes parallel to the
// original path, clear of it but crossing the detour. Script just the passing
// car so its driver's braking cannot mask a missed crossing by the civilian.
function scene(motion,id,z,mode='solo'){
  const local={id:'local',x:0,z:15,health:100,wanted:0,inputAt:-10,lastCrime:-100};
  const parked={id:'parked',x:4,z:0,heading:Math.PI/2,speed:0,w:2,d:4};
  const passing={...parked,id:'passing',x:8,z,speed:8,vx:-8,vz:0,npcDriver:true};
  const n={id,kind:'civilian',motion,health:100,heading:-Math.PI/2,speed:0,x:0,z:0,
    path:[{x:-10,z:0},{x:15,z:0}],pathIndex:1,panicUntil:0};
  const state={mode,phase:'active',missionId:FREE_ROAM.id,elapsed:0,players:{local},
    npcs:[n],traffic:[],units:[],cars:[parked,passing],effects:[],policeVersion:1,dispatchQueue:{}};
  return {n,parked,passing,state,step(dt){
    passing.x+=passing.vx*dt;
    stepState(state,dt);
  }};
}

for(const motion of ['walk','cycle']){
  test('Career '+motion+' yields before turning around a parked car, then clears the obstacle',()=>{
    // The two IDs prefer opposite sides of a symmetric obstruction.
    for(const [id,z] of [['w',2.45],['h',-2.45]])for(const hz of [30,60,120]){
      const {n,passing,step}=scene(motion,id,z);
      const path=structuredClone(n.path);
      step(1/hz);
      assert.equal(n.behavior,'yield');
      assert.equal(n.anim,'idle');
      assert.equal(Math.hypot(n.x,n.z),0);
      let resumed=false;
      for(let i=1;i<9*hz&&n.x<9;i++){
        step(1/hz);
        if(motion==='cycle')assert.equal(vehicleSeparation(n,passing),null,'including both wheels');
        assert.ok(Math.abs(n.x-4)>=2.5||Math.abs(n.z)>=1.5,'clear of the parked car');
        if(!resumed&&n.speed>0){
          assert.equal(n.anim,motion==='cycle'?'ride':'walk');
          assert.ok(n.z*z>0,'returns to the intended detour');
          resumed=true;
        }
      }
      assert.ok(resumed&&n.x>=9,'passes the obstruction without getting stuck');
      assert.deepEqual(n.path,path);
      assert.equal(n.pathIndex,1);
    }
  });
}

test('an AI driver and a civilian both make progress past a parked car on Dëshmorët e Kombit',()=>{
  const from=205,to=206,a=WORLD.graph.nodes[from],b=WORLD.graph.nodes[to];
  const len=Math.hypot(a[0]-b[0],a[1]-b[1]),heading=Math.atan2(a[0]-b[0],a[1]-b[1]);
  const center=lanePoint({from,to,lane:1.65,len},.45);
  const sin=Math.sin(heading),cos=Math.cos(heading);
  const forward=p=>(p.x-center.x)*sin+(p.z-center.z)*cos;
  for(const motion of ['walk','cycle'])for(const hz of [30,60,120]){
    // Rotate the same encounter onto the mapped lane and let the actual
    // traffic solver drive. Previously both actors stopped and waited.
    const {n,parked,passing,state}=scene(motion,'w',2.45);
    for(const p of [n,...n.path,state.players.local,...state.cars]){
      const {x,z}=p;
      p.x=center.x+x*sin-(z-2.45)*cos;
      p.z=center.z+x*cos+(z-2.45)*sin;
    }
    n.heading=heading-Math.PI;
    parked.heading=heading;
    Object.assign(passing,{heading,node:from,next:to,model:'sedan',cruise:8,seed:1,vx:-8*sin,vz:-8*cos});
    state.cars=[parked];
    state.traffic=[passing];
    for(let i=0;i<9*hz&&forward(n)<9;i++)stepState(state,1/hz);
    assert.ok(forward(n)>=9&&forward(passing)<-4,'both clear the obstacle');
    assert.equal(n.health,100);
  }
});

test('an unobstructed detour stays open and connected play keeps its original steering order',()=>{
  for(const motion of ['walk','cycle']){
    for(const [z,mode] of [[-2.45,'solo'],[2.45,'coop']]){
      const {n,step}=scene(motion,'w',z,mode);
      step(1/60);
      assert.ok(n.z>0&&n.speed>0);
      assert.equal(n.anim,motion==='cycle'?'ride':'walk');
    }
  }
});
