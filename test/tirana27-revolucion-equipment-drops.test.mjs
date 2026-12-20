import test from 'node:test';
import assert from 'node:assert/strict';
import {begin, step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {clearPath} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import {dropEquipment,stepEquipment,kitDropLimit} from '../webapp/src/games/tiranastreets-november/revolucion/equipmentDrops.mjs';
import {knockDown,legInjury,stepRescue} from '../webapp/src/games/tiranastreets-november/revolucion/evacuation.mjs';
import {recoverOfficer} from '../webapp/src/games/tiranastreets-november/revolucion/officerCondition.mjs';

function scene() {
  const s=begin(0,false,{...preset('free'),count:60,seed:2027});
  const {agents,kit}=s.session.crowd;
  s.nextEffect=Infinity;
  s.player.x=0;
  s.player.z=-3;
  for (const a of agents) a.visible=false;
  return {s,agents,kit};
}

test('each FNSH collapse drops one complete kit at the original pose, even after repeat contacts',()=>{
  const {s,agents,kit}=scene();
  const crew=agents.filter(a=>a.unit==='fnsh').slice(0,4);
  const patrol=agents.find(a=>a.side<0 && a.unit!=='fnsh');
  for (const a of [...crew,patrol]) {
    a.visible=true;
    knockDown(s,a);
    knockDown(s,a);
  }
  assert.equal(kit.drops.length,4);
  assert.ok(kit.drops.every(d=>d.spray));
  assert.equal(patrol.equipmentDropped,false);
  const drop={...kit.drops[0]};
  crew[0].x+=2;
  step(s,{x:0,y:0},0);
  assert.deepEqual(kit.drops[0],drop);
  assert.ok(crew[0].equipmentDropped);
  assert.deepEqual(scene().kit.drops,[]);
});

test('falls from loss of balance or health use the same one-off equipment release and recovery',()=>{
  for(const reason of ['balance','health']) {
    const {s,agents,kit}=scene();
    const a=agents[0], d=s.duel;
    Object.assign(a,{x:0,z:-10,yaw:Math.PI,visible:true});
    d.engaged=true;
    if (reason==='balance') a.balance=1;
    else a.duel.health=1;
    a.duel.armor=0;
    for(let i=0;i<2;i++) {
      d.shots.push({kind:'chalk',x:0,y:1.08,z:-9.1,vx:0,vy:0,vz:-65,age:0,gravity:0,life:1,
        action:{id:100+i,kind:'chalk',author:-1,targets:[]}});
      finishArcade(s,1/60);
      assert.equal(d.last.material,'body');
      assert.ok(!d.last.head && !d.last.leg);
      assert.ok(a.knockedOut && a.equipmentDropped);
      assert.equal(kit.drops.length,1);
      assert.equal(kit.drops[0].spray,true);
    }
    // Collecting the kit cannot re-equip the patient.
    Object.assign(s.player,{x:a.x,z:a.z});
    stepEquipment(s,1,clearPath);
    assert.ok(kit.pickup?.spray && a.equipmentDropped);
    assert.equal(kit.drops.length,0);
  }
});

test('a second collapse only drops another kit after recovery and return to duty',()=>{
  const {s,agents,kit}=scene();
  const a=agents[0];
  a.visible=true;
  knockDown(s,a);
  const first={...kit.drops[0]};
  stepRescue(s.session.crowd,{blockers:s},a.extraction,()=>{},clearPath);
  assert.ok(!a.equipmentDropped && !a.knockedOut && a.duel.rejoin);
  knockDown(s,a);
  assert.equal(kit.drops.length,1);
  recoverOfficer(a,a.duel.rejoin);
  a.z-=2;
  knockDown(s,a);
  assert.equal(kit.drops.length,2);
  assert.deepEqual(kit.drops[0],first);
  assert.equal(kit.drops[1].z,a.z);
  assert.ok(kit.drops[1].spray && a.equipmentDropped);
});

test('automatic pickup runs on the session tick once, after landing, on foot and with a clear path',()=>{
  const {s,agents,kit}=scene();
  dropEquipment(s,{...agents[0],x:0,z:-4});
  const wall={minX:-1,maxX:1,minZ:-3.51,maxZ:-3.5,minY:0,maxY:1,material:'wall'};
  for(let i=0;i<42;i++) step(s,{x:0,y:0},1/60);
  assert.ok(!kit.pickup);
  s.duel.walls.push(wall);
  for(let i=0;i<12;i++) step(s,{x:0,y:0},1/60);
  assert.ok(!kit.pickup);
  s.duel.walls.length=0;
  const camera=s.session.camera.kind;
  s.session.camera.kind='spectator';
  stepEquipment(s,.02,clearPath);
  s.session.camera.kind=camera;
  s.contact.risk=.4;
  stepEquipment(s,.02,clearPath);
  s.contact.risk=0;
  s.tour.ride.active=0;
  stepEquipment(s,.02,clearPath);
  s.tour.ride.active=-1;
  assert.equal(kit.drops.length,1);
  const first=kit.drops[0];
  step(s,{x:0,y:0},1/60);
  assert.equal(kit.pickup,first);
  assert.equal(kit.drops.length,0);
  kit.pickup=null;
  step(s,{x:0,y:0},1/60);
  assert.equal(kit.pickup,null);
});

test('ground items stay bounded and expire, leg support never duplicates them',()=>{
  const {s,agents,kit}=scene();
  agents[0].visible=true;
  legInjury(s,agents[0]);
  knockDown(s,agents[0]);
  assert.equal(kit.drops.length,0);
  for(let i=0;i<kitDropLimit+2;i++) dropEquipment(s,{...agents[0],x:1,z:-14});
  assert.equal(kit.drops.length,kitDropLimit);
  assert.equal(kit.drops[0].id,3);
  stepEquipment(s,75,clearPath);
  assert.deepEqual(kit.drops,[]);
  assert.equal(kit.pickup,null);
});
