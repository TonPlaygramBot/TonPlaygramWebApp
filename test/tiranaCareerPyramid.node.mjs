import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {WORLD,collide} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {MOTOR,createBody,stepMotor} from '../webapp/src/games/tiranastreets-november/street-career/playerCore.mjs';
import {PYRAMID,DECK} from '../webapp/src/games/tiranastreets-november/street-career/pyramidWalk.mjs';

const world=new StreetWorld(undefined,true,'solo');
const anchor=WORLD.landmarks.find(l=>l.id===PYRAMID.id);
function point(u,v) {
  const c=Math.cos(PYRAMID.yaw),s=Math.sin(PYRAMID.yaw);
  return {x:anchor.x+c*u+s*v,z:anchor.z+c*v-s*u};
}
for(const [side,u,v] of [['front',0,1],['west',-1,0],['north',0,-1]]){
  test('walk up and down the '+side+' staircase without a vault or a teleport',()=>{
    const p={...point(u*31,v*31),y:.08};
    for(const direction of [-1,1]){
      const start=direction<0?31:6;
      for(let i=1;i<=250;i++){
        const prev=p.y,r=start+direction*i*.1;
        const q=point(r*u,r*v);
        world.move(p,q.x-p.x,q.z-p.z,MOTOR.standing,MOTOR.step);
        assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.001,JSON.stringify({p,q,r}));
        assert.ok(Math.abs(p.y-prev)<=MOTOR.step+.0001);
        assert.ok(world.clearance(p,MOTOR.standing));
        assert.ok(Math.abs(world.surface(p.x,p.z,p.y+.015)-p.y)<.001);
      }
      assert.ok(Math.abs(p.y-(direction<0?DECK+.12:.08))<.001);
    }
  });
}
test('roof kiosks remain solid, stair rays hit a tread and vehicle collision is unchanged',()=>{
  assert.ok(!world.clearance({...point(-5,-3.4),y:DECK+.12},1.78));
  const q=point(0,16);
  const hit=world.cast({...q,y:28},{x:0,y:-1,z:0},35);
  assert.ok(Math.abs(hit.point.y-world.surface(q.x,q.z))<.001);
  assert.equal(collide({...anchor},1.4),true);
  assert.equal(new StreetWorld([],false,'solo').pyramid,undefined);
});

test('Career foot input reaches the summit with grounded locomotion and no jump',()=>{
  const state={elapsed:0,mode:'solo'},p=point(0,31),body=createBody(PYRAMID.yaw);
  const input={yaw:PYRAMID.yaw,pitch:0,x:0,y:1};
  for(let i=0;i<270;i++){
    state.elapsed+=1/60;
    stepMotor(state,p,body,input,1/60,world,()=>{},assert.fail);
    assert.equal(body.grounded,true);
  }
  assert.ok(Math.abs(body.y-(DECK+.12))<.001,JSON.stringify({p,body}));
});

test('the glass lanterns and the slide are not alternate staircases',()=>{
  for(const [u,v,du,dv] of [[31,0,-8,0],[13,31,0,-8]]){
    const p={...point(u,v),y:.08},target=point(u+du,v+dv);
    assert.equal(world.move(p,target.x-p.x,target.z-p.z,MOTOR.standing,MOTOR.step),true);
    assert.ok(p.y<.2);
  }
});

test('two free-roam visitors use opposite stairways, turn on the deck, and retreat down the steps on alarm',async()=>{
  const {createState,FREE_ROAM}=await import('../webapp/src/games/tiranastreets-november/shared/engine.mjs');
  const {StreetSimulation}=await import('../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs');
  const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'solo');
  const sim=new StreetSimulation(state,world);
  const {pyramidVisitors}=await import('../webapp/src/games/tiranastreets-november/street-career/pyramidWalk.mjs');
  pyramidVisitors(state,world.pyramid);
  const visitors=state.npcs.filter(n=>n.role==='pyramid-visitor');
  assert.equal(visitors.length,2);
  for(const n of visitors){
    let top=false,base=false,turns=0;
    for(let tick=0;tick<1800;tick++){
      const index=n.pathIndex;
      state.elapsed=tick/20;
      assert.ok(sim.hooks.life.managedNPC(n,.05));
      if(index!==n.pathIndex) turns++;
      if(tick%8===0){
        assert.ok(world.pyramid.onFlight(n.x,n.z));
        assert.ok(world.clearance(n,MOTOR.standing),JSON.stringify(n));
        assert.equal(world.surface(n.x,n.z,n.y+.015),n.y);
        if(n.y>=DECK&&n.anim==='idle')top=true;
        if(n.y<.4&&n.anim==='idle')base=true;
      }
    }
    assert.ok(top&&base&&turns>=2,JSON.stringify({n,turns,top,base}));
    n.panicUntil=state.elapsed+55;
    for(let i=0;i<75;i++){
      state.elapsed+=.4;
      sim.hooks.life.managedNPC(n,.4);
    }
    assert.ok(n.y<.4&&n.speed===0);
  }
});
