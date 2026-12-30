import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyInput,FREE_ROAM} from '../shared/engine.mjs';
import {StreetWorld} from './spatialCore.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {MOTOR} from './playerCore.mjs';

function scene(weather,lawn=true,solids=[],career=true) {
  const p={id:'local',x:-45,z:310,health:100,armor:0,cash:0,kills:0,wanted:0,lastCrime:0,lastDamage:-100,
    weapon:'',carriedSlots:[],inventory:{},input:emptyInput(),inputAt:-100,heading:0,speed:0,index:0,nextShot:0};
  const state={mode:'solo',missionId:FREE_ROAM.id,phase:'active',elapsed:1,difficulty:'normal',players:{local:p},
    npcs:[],units:[],cars:[],traffic:[],effects:[],effectSeq:0,policeVersion:1,dispatchQueue:{},shops:[],pickups:[]};
  const sim=new StreetSimulation(state,new StreetWorld(solids,false),{streetKitOnly:career,civicWalk:false});
  sim.weather=weather;
  sim.careerLawnAt=()=>lawn;
  return sim;
}

function travel(sim,input,seconds,hz=60) {
  sim.setIntent(input);
  for(let i=0;i<Math.round(seconds*hz);i++){
    sim.state.elapsed+=1/hz;
    sim.move(sim.state,sim.player,1/hz);
  }
}

function coast(weather,hz) {
  const sim=scene(weather);
  sim.body.vz=-MOTOR.sprint;
  sim.player.speed=MOTOR.sprint;
  travel(sim,{},1,hz);
  assert.equal(sim.player.speed,0);
  assert.ok(!sim.body.lawnSkid);
  return 310-sim.player.z;
}
const sprint={fast:true,y:1};

test('rain and snow lengthen sprint braking, then regain footing at 30–120 Hz',()=>{
  const stops=[30,60,120].map(hz=>{
    const dry=coast({},hz),wet=coast({rain:1},hz),snow=coast({snow:1},hz);
    assert.ok(dry+.1<wet && wet<snow && snow<3,[dry,wet,snow]);
    return snow;
  });
  assert.ok(Math.max(...stops)-Math.min(...stops)<.2,stops);
});

test('wet grass changes sprint turns only in Career and pause clears the brace',()=>{
  const turn=sim=>{
    travel(sim,sprint,1);
    const entry=sim.player.z;
    travel(sim,{x:1,fast:true},.35);
    return {drift:entry-sim.player.z,brace:sim.body.lawnSkid || 0};
  };
  const wet=scene({rain:1}),dry=turn(scene());
  for(const sim of [scene({rain:1},false),scene({rain:1},true,[],false),scene({wetness:1})]){
    assert.deepEqual(turn(sim),dry);
  }
  const skid=turn(wet);
  assert.ok(skid.drift>dry.drift+.1 && skid.brace>.3,JSON.stringify({dry,skid}));
  wet.pause();
  assert.equal(wet.body.lawnSkid,0);
});

test('leaving grass restores grip immediately while the arms settle smoothly',()=>{
  const sim=scene({snow:1});
  travel(sim,sprint,1);
  travel(sim,{x:1,fast:true},.25);
  const brace=sim.body.lawnSkid;
  sim.careerLawnAt=()=>false;
  const {vx,vz}=sim.body;
  travel(sim,sprint,1/60);
  assert.ok(sim.body.lawnSkid>0 && sim.body.lawnSkid<brace);
  assert.ok(Math.abs(Math.hypot(sim.body.vx-vx,sim.body.vz-vz)-MOTOR.accel/60)<1e-8);
  travel(sim,sprint,.5);
  assert.equal(sim.body.lawnSkid,0);
});

test('walking, aiming, firing and elevated routes never sample the grass below',()=>{
  const sim=scene({snow:1});
  sim.careerLawnAt=()=>assert.fail('unexpected lawn query');
  travel(sim,{y:1},1);
  sim.player.speed=MOTOR.sprint;
  sim.body.aim=true;
  assert.equal(sim.lawnSaturation(sim.player),0);
  sim.body.aim=false;
  sim.setIntent({...sprint,fire:true});
  assert.equal(sim.lawnSaturation(sim.player),0);
  sim.setIntent(sprint);
  sim.body.y+=3;
  assert.equal(sim.lawnSaturation(sim.player),0);
});

test('a sliding runner still hits the wall and stops bracing',()=>{
  const wall={id:'wall',h:3,p:[[-47,305],[-43,305],[-43,306],[-47,306]]};
  const sim=scene({hail:1},true,[wall]);
  travel(sim,sprint,1.5);
  assert.ok(sim.player.z>=306 && sim.player.z<307,sim.player.z);
  assert.ok(!sim.body.lawnSkid);
  assert.equal(sim.player.speed,0);
});
