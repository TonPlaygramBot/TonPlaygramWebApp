import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, effects, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { stepField } from '../webapp/src/games/tiranastreets-november/revolucion/fieldTeams.mjs';
import { stepLight } from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
import { pepperExposure, stepResponse, strideScale } from '../webapp/src/games/tiranastreets-november/revolucion/playerResponse.mjs';

const dt=1/60;
const idle={x:0,y:0};
function encounter(equipped={},glove=false) {
  const s=begin(0,false,{career:true,mode:'free',count:30,district:0});
  s.nextEffect=Infinity;
  Object.assign(s.equipped,equipped);
  s.player.x=0;
  s.player.z=-4;
  s.starMist.glove.taken=glove;
  s.session.camera.kind='first';
  return s;
}

function cloud(s) {
  Object.assign(s.duel.light,{phase:'cloud',age:0,x:0,y:.22,z:-4.8,reflected:true});
}

test('a returned cloud still affects gloved players on the very first exposed tick, but never through cover',()=>{
  const s=encounter({},true);
  cloud(s);
  s.duel.walls.push({minX:-1,maxX:1,minZ:-4.45,maxZ:-4.35,minY:0,maxY:2,material:'wall'});
  const advance=()=>{
    stepLight(s,idle,dt);
    stepField(s,dt,effects);
    stepResponse(s,dt);
  };
  advance();
  assert.equal(s.feedback.inCloud,false);
  assert.equal(s.session.field.player.exposure,0);
  assert.equal(s.stamina,100);
  s.duel.walls.pop();
  advance();
  assert.ok(s.feedback.inCloud && s.feedback.veil>0);
  assert.equal(s.session.field.player.exposure,dt);
  assert.ok(s.stamina<100);
});

test('Career eye and breathing protection work independently, including under full headgear',()=>{
  for (const [gear,eyes,mask] of [
    [{},false,false],
    [{mask:true},false,true],
    [{goggles:true},true,false],
    [{mask:true,goggles:true},true,true],
    [{motorbike:true},true,true],
    [{motorbike:true,mask:true,goggles:true},true,true]
  ]) {
    const s=encounter(gear,true);
    cloud(s);
    for (let i=0;i<60;i++) step(s,idle,dt,true);
    const {player}=s.session.field;
    assert.equal(s.feedback.veil,eyes ? 0 : 1);
    assert.equal(!!player.eyeSting,!eyes);
    if (eyes) {
      assert.equal(player.exposure,0);
      assert.equal(player.assigned,-1);
    }
    assert.equal(s.session.camera.focusLoad,mask ? 0 : 1);
    assert.equal(s.feedback.mist,mask ? .5 : 1);
    assert.ok(Math.abs(100-s.stamina-(mask ? 3.5 : 7))<1e-6);
    assert.equal(s.session.field.patrolHits.canister,0);
  }
});

test('picking up goggles in a plume stops further accumulation and keeps past injuries',()=>{
  const s=encounter();
  const item=s.gearPickups.find(item=>item.id==='goggles');
  cloud(s);
  for(let i=0;i<12;i++) step(s,idle,dt,true);
  const patient=s.session.field.player;
  assert.ok(patient.exposure>0 && s.feedback.veil>0);
  patient.injury=2;
  Object.assign(item,{x:s.player.x,z:s.player.z});
  for(let i=0;i<15;i++) step(s,idle,dt,true);
  assert.ok(item.taken && s.equipped.goggles);
  assert.match(s.gearNotice,/gas eye irritation/);
  assert.match(s.gearPickups.find(item=>item.id==='mask').benefit,/stamina loss/);
  assert.equal(patient.exposure,0);
  assert.equal(patient.eyeSting,0);
  assert.ok(patient.injury>0);
  assert.equal(s.feedback.veil,0);
  assert.ok(s.session.camera.focusLoad>0);
});

test('street and drone gas hazards apply one mask and one goggles bonus before armor',()=>{
  for (const type of ['mist','drone']) {
    const s=encounter({motorbike:true,mask:true,goggles:true});
    s.armor=3;
    s.hazards.push({type,age:0,x:s.player.x,z:s.player.z,hit:false});
    step(s,idle,dt,true);
    assert.equal(s.armor,0);
    assert.equal(s.resolve,100-(effects[type].damage*.5-3));
    assert.equal(s.blur,1.7*.3);
  }
});

test('a protected pepper hit cannot slow the motor behind a clear lens',()=>{
  for(const gear of [{mask:true},{motorbike:true},{mask:true,goggles:true}]) {
    const s=encounter(gear);
    pepperExposure(s);
    s.contact.distress=1;
    stepResponse(s,.3);
    assert.equal(s.feedback.pepper,0);
    assert.equal(s.feedback.sting,0);
    assert.equal(strideScale(s),1);
  }
  const bare=encounter(), glasses=encounter({goggles:true});
  for(const s of [bare,glasses]) {
    pepperExposure(s);
    stepResponse(s,.6);
  }
  assert.ok(bare.feedback.pepper>0);
  assert.equal(glasses.feedback.pepper,0);
});
