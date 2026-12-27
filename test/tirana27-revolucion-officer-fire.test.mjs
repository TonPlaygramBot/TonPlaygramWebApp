import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {finishArcade} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {pressureOfficer,flareRetreat,recoverOfficer} from '../webapp/src/games/tiranastreets-november/revolucion/officerCondition.mjs';
import {stepOfficerFire} from '../webapp/src/games/tiranastreets-november/revolucion/officerFire.mjs';
import {openContact} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {sampleStreetPose,streetPose} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import {createFireKit} from '../webapp/src/games/tiranastreets-november/revolucion/fireKit.mjs';

function scene() {
  const s=begin(0,false,preset('free'));
  s.nextEffect=Infinity;
  s.duel.engaged=true;
  const [p,h]=s.duel.actors;
  for(const a of s.duel.actors.slice(2)) a.hidden=true;
  Object.assign(p,{x:0,z:-12,resolve:100});
  Object.assign(h,{x:5,z:-12});
  return {s,p,h,v:p.duel};
}
const flare=id=>({id,kind:'flare',author:-1});

test('three independent fires add strain and time once, with a hard limit and an uninterrupted return',()=>{
  const {s,p,v}=scene();
  assert.ok(pressureOfficer(s,p,flare(1),false));
  assert.equal(v.flareCue,flareRetreat);
  const base=p.resolve;
  for(const action of [flare(1),{...flare(2),group:true,round:1},flare(3)]) {
    assert.ok(!pressureOfficer(s,p,action,action.id===3));
    assert.equal(v.flareCue,flareRetreat);
    assert.equal(p.resolve,base);
  }
  for(let i=4;i<20;i++) pressureOfficer(s,p,flare(i),false);
  assert.equal(v.flareCue,flareRetreat+3);
  assert.equal(p.resolve,base-16);
  assert.deepEqual(v.flareSources,[1,4,5]);
  assert.equal(v.stun,0);
  recoverOfficer(p,v.withdraw);
  assert.ok(v.rejoin && !v.flareCue && !v.withdraw);
  assert.ok(!pressureOfficer(s,p,flare(20),false));
});

test('separate ground flares intensify an existing fire without repeating the contact each tick',()=>{
  const {s,p,v}=scene();
  const zone=id=>({...flare(id),x:p.x,y:.015,z:p.z,radius:1.8,life:5.5,age:0});
  s.duel.zones.push(zone(1),zone(2));
  finishArcade(s,tick);
  assert.equal(v.flareCue,flareRetreat+1.5);
  const after=p.resolve;
  for(let i=0;i<20;i++) finishArcade(s,tick);
  assert.equal(p.resolve,after);
  s.duel.zones.push(zone(3));
  finishArcade(s,tick);
  assert.equal(p.resolve,after-8);
  assert.equal(v.flareSources.length,3);
  assert.ok(v.reaction<1e-9);
});

test('one running helper extinguishes the moving fire at close range on the fixed clock',()=>{
  function replay(hz) {
    const {s,p,h,v}=scene(),clock=fixedClock();
    pressureOfficer(s,p,flare(1),false);
    let fastest=0,sprayed=0,ended=0;
    for(let i=0;i<hz*5;i++) clock(1/hz,dt=>{
      step(s,{x:0,y:0},dt);
      assert.ok(s.duel.actors.filter(a=>a.extinguishing).length<=1);
      if (h.extinguishing) {
        assert.equal(h.extinguishing.target,p.id);
        assert.equal(h.duel.guard,0);
        assert.equal(h.duel.action,null);
        fastest=Math.max(fastest,Math.hypot(h.vx,h.vz));
        if(h.extinguishing.spray) {
          const gap=Math.hypot(p.x-h.x,p.z-h.z);
          assert.ok(gap>1.35 && gap<2.4);
          sprayed++;
        }
      }
      if (!v.flareCue && !ended) ended=s.elapsed;
    });
    assert.ok(fastest>2 && sprayed>20);
    assert.ok(ended>2 && ended<flareRetreat && v.withdraw>0);
    assert.equal(h.extinguishing,null);
    return {fastest,sprayed,ended};
  }
  assert.deepEqual(replay(30),replay(120));
});

test('a barrier, an ongoing arrest and an evacuation prevent use of the extinguisher',()=>{
  const {s,p,h}=scene();
  pressureOfficer(s,p,flare(1),false);
  function assign(){stepOfficerFire(s.session.crowd,{blockers:s},tick,openContact);}
  s.duel.walls.push({minX:1,maxX:2,minY:0,maxY:3,minZ:-13,maxZ:-11,material:'wall'});
  assign();
  assert.equal(h.extinguishing,null);
  s.duel.walls.length=0;
  s.contact.ownerId=h.id;
  assign();
  assert.equal(h.extinguishing,null);
  s.contact.ownerId=-1;
  assign();
  assert.ok(h.extinguishing);
  h.evac={patient:2};
  assign();
  assert.equal(h.extinguishing,null);
  const spot={x:h.x,z:h.z};
  s.duel.zones.push({...flare(2),...spot,y:.015,radius:1.8,life:5.5,age:0});
  finishArcade(s,tick);
  assert.equal(h.duel.flareCue,0);
  assert.deepEqual({x:h.x,z:h.z},spot);
});

test('the panic gesture follows simulation time and the visible mist originates at the nozzle',()=>{
  const {s,p}=scene();
  pressureOfficer(s,p,flare(1),false);
  const cue=(t,calm)=>sampleStreetPose(streetPose(),p,s.duel.actors,s.contact,t,tick,calm);
  assert.ok(cue(1,false).panic);
  assert.notEqual(cue(1,false).flinchBeat,cue(1.2,false).flinchBeat);
  assert.equal(cue(1,true).flinchBeat,0);
  const root=new T.Group(), rig=new T.Group(), camera=new T.PerspectiveCamera();
  const kit=createFireKit(root), mist=root.getObjectByName('FNSH · extinguisher spray');
  rig.position.set(2,0,3);
  rig.rotation.y=Math.PI;
  kit.draw(rig,{x:2,z:4.6},.7,camera,true);
  assert.ok(mist.visible && mist.count>24);
  const matrix=new T.Matrix4();
  mist.getMatrixAt(0,matrix);
  assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(new T.Vector3(2.22,1.22,3.735))<1e-5);
  kit.hide();
  assert.ok(root.children.every(mesh=>!mesh.visible));
  kit.dispose();
  assert.equal(root.children.length,0);
});

test('an officer returns to the line if a Career car burns out while the district sleeps',()=>{
  const {s,h}=scene();
  h.extinguishing={target:-1,vehicle:{age:8}};
  // The host clock has already retired the last burning car.
  s.session.field.streetCars=[];
  stepOfficerFire(s.session.crowd,{recovery:s},.2,()=>true);
  assert.equal(h.extinguishing,null);
});
