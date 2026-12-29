import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {LANA_JET_SKI_DOCKS as DOCKS,LANA_REACH as reach,LANA_SKI_Y,stepLanaJetSki} from '../webapp/src/games/tiranastreets-november/street-career/lanaJetSki.mjs';
import {captureCheckpoint,restoreCheckpoint} from '../webapp/src/games/tiranastreets-november/street-career/checkpointCore.mjs';
import {createState,FREE_ROAM,MISSIONS} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';

const simNew=(opts,mission=FREE_ROAM.id)=>new StreetSimulation(createState([{id:'local',name:'You'}],mission,'solo'),undefined,opts);
const dock=DOCKS[1];
function position(sim,dock){
  sim.player.x=dock.x;sim.player.z=dock.z;
  sim.body.y=sim.world.surface(dock.x,dock.z);sim.body.grounded=true;
}
function course(q){const p=reach.project(q.x,q.z);
  assert.ok(reach.min-.04<=p.along&&p.along<=reach.max+.04,`Bridge constraint: ${p.along}`);
  assert.ok(Math.abs(p.offset)<=reach.halfWidth+.04,`Bank constraint: ${p.offset}`);
  return p;
}
const gap=(p,r)=>{
  const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1];
  const t=Math.max(0,Math.min(1,((p.x-r.a[0])*dx+(p.z-r.a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p.x-r.a[0]-t*dx,p.z-r.a[1]-t*dz);
};

test('three dry boarding points are attached to the original Lana GLBs, away from lanes and decks',()=>{
  assert.equal(DOCKS.length,3);
  assert.ok(reach.max-reach.min>240&&reach.max-reach.min<250);
  const sim=simNew();
  for(const d of DOCKS){
    position(sim,d);
    assert.ok(sim.body.y>LANA_SKI_Y+1.9);
    assert.ok(sim.lanaSki.boardable(d));
    assert.equal(sim.lanaSkiMapTask().point.id,dock.id);
    const p=course({x:d.homeX,z:d.homeZ});
    assert.ok(Math.abs(p.offset-2)<.001);
    assert.ok(WORLD.roads.every(r=>r.walk||gap(d,r)>r.w/2+2));
    assert.ok(WORLD.roads.some(r=>r.walk&&gap(d,r)<8));
    // Walk in from the street side. A standable point surrounded by
    // obstacles would still leave a player trapped on dismount.
    const {offset}=reach.project(d.x,d.z);
    for(let step=0;step<=1;step+=.1){
      const p=reach.at(d.along,offset+step);
      assert.ok(sim.world.clearance({...p,y:sim.world.surface(p.x,p.z,0)+.08},1.78,.36),d.id);
    }
    assert.ok(sim.lanaSki.board(d.id));
    const blocker={id:'stopped',x:d.x,z:d.z};
    sim.state.cars.push(blocker);
    assert.equal(sim.lanaSki.exit(),false);
    sim.state.cars.pop();
    assert.ok(sim.lanaSki.exit());
    assert.equal(sim.player.x,d.x);
    assert.equal(sim.player.z,d.z);
  }
});

test('actual solo action path boards, steers, brakes, and exits only at the dry home bank',()=>{
  const sim=simNew();position(sim,dock);
  assert.ok(sim.resolve().some(a=>a.targetId===dock.id&&a.enabled));
  assert.equal(sim.execute('interact','lana-ski:999'),false);
  assert.equal(sim.execute('interact',dock.id),true);
  const craft=sim.lanaSki.current;
  assert.equal(sim.body.interaction,'watercraft');
  assert.deepEqual(sim.resolve().filter(a=>a.visible).map(a=>a.id),['interact']);
  const heading=craft.heading;
  sim.setIntent({x:.3,y:1,yaw:heading,pitch:0,fire:true,fast:false,brake:false});
  sim.move(sim.state,sim.player,1/30);
  assert.ok(craft.heading<heading&&craft.speed>0);
  assert.equal(sim.player.x,craft.x);
  const aim=reach.at(dock.along-86,0);
  Object.assign(craft,{x:aim.x,z:aim.z,heading:aim.heading,speed:0});
  sim.lanaSki.align();
  assert.equal(sim.execute('interact',dock.id),false);
  assert.ok(sim.lanaSki.returnRoute().length>3);
  Object.assign(craft,{x:dock.homeX,z:dock.homeZ,speed:3});
  assert.equal(sim.execute('interact',dock.id),false);
  sim.setIntent({x:0,y:1,yaw:heading,pitch:0,fire:false,fast:false,brake:true});
  for(let n=0;n<16;n++)sim.move(sim.state,sim.player,1/30);
  assert.ok(Math.abs(craft.speed)<1);
  assert.equal(sim.execute('interact',dock.id),true);
  assert.equal(sim.lanaSki.current,null);
  assert.equal(sim.player.x,dock.x);
  assert.equal(sim.player.z,dock.z);
  assert.equal(sim.body.grounded,true);
});

test('sustained acceleration cannot cross either bridge or escape the channel',()=>{
  for(const [along,offset,angle] of [[reach.min+1,0,Math.PI],[reach.max-1,0,0],[dock.along,2.7,-Math.PI/2],[dock.along,-2.7,Math.PI/2]]){
    const q=reach.at(along,offset);q.heading+=angle;q.speed=10;q.roll=0;
    for(let i=0;i<600;i++){stepLanaJetSki(q,{x:0,y:1,brake:false},1/60);course(q);}
  }
});

test('story/campaign, land vehicles and blocked docks do not offer boarding; reload returns to the bank',()=>{
  const story=simNew({civicWalk:false});position(story,dock);
  assert.equal(story.lanaSki,null);
  assert.ok(!story.resolve().some(a=>a.kind==='lana-ski-board'));
  const mission=simNew(undefined,MISSIONS.find(m=>m.id!==FREE_ROAM.id).id);position(mission,dock);
  assert.ok(!mission.resolve().some(a=>a.kind==='lana-ski-board'));
  const sim=simNew();position(sim,dock);
  sim.player.carId='car-held';assert.equal(sim.lanaSki.boardable(dock),false);sim.player.carId=null;
  assert.ok(sim.execute('interact',dock.id));
  const saved=captureCheckpoint(sim);
  assert.equal(saved.player.x,dock.x);assert.equal(saved.player.z,dock.z);
  const reloaded=simNew();
  assert.equal(restoreCheckpoint(reloaded,saved,()=>{}),true);
  assert.equal(reloaded.lanaSki.current,null);
  assert.equal(reloaded.player.x,dock.x);assert.equal(reloaded.player.z,dock.z);
});

test('the mobile game exposes the watercraft map task, steering, brake, and dismisses combat',async()=>{
  const base='../webapp/src/games/tiranastreets-november/';
  const get=name=>readFile(new URL(base+name,import.meta.url),'utf8');
  const game=await get('street-career/StreetCareerGame.tsx'),runtime=await get('street-career/StreetCareerRuntime.ts');
  const renderer=await get('street-career/StreetRenderer.ts');
  assert.match(game,/skiTask=runtime.current\?\.simulation.lanaSkiMapTask/);
  assert.match(game,/pointer\('brake'\)\}>FRENO/);
  assert.match(game,/!driving && !flying && !riding && <CarriedWeaponHud\b/);
  assert.match(game,/label=\{riding \? 'Drejto jet ski/);
  // The parachute input override must stay behind the Royale mode gate.
  assert.match(runtime,/readStreet\(this\.renderer\.yaw, this\.renderer\.pitch, !!p\.carId,\s*this\.royalePreview&&this\.simulation\.access\.parachute\.royale===true&&this\.simulation\.access\.parachute\.open\)/);
  assert.match(renderer,/this.landscape.setLanaRider\(craft\?\?null,state\.elapsed\)/);
});
