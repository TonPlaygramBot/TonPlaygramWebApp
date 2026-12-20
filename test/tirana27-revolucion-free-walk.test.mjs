import {test} from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {guideDistrict} from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import {walkCity,toWorld,toLocal,directionsTo} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

function foot([ax,az],[bx,bz],i=2) {
  return toWorld(i,walkCity(i,toLocal(i,{x:ax,z:az}),toLocal(i,{x:bx,z:bz}),true,true,true));
}
function traverse(path,i) {
  for(let k=1;k<path.length;k++) {
    const [x,z]=path[k], reached=foot(path[k-1],path[k],i);
    assert.ok(Math.hypot(reached.x-x,reached.z-z)<1e-5,JSON.stringify({x,z,reached}));
  }
}

test('Rinia grass, Taivani entrance and café gates stay walkable from either local frame',()=>{
  const garden=[[545.64,124.72],[546.73,129.16],[549.34,139.84],[550.54,144.75],[553.87,158.36],
    [555.06,163.23],[560.57,174.43],[562.06,177.48]];
  for(const i of [2,4]) {
    for(const walk of [garden,[[-65,278],[-40,278]],[[-70,306.5],[-32,299.5]]]) {
      traverse(walk,i);
      traverse(walk.slice().reverse(),i);
    }
    const bearing=directionsTo(i,toLocal(i,{x:-40,z:278}),4,true);
    assert.ok(Number.isFinite(bearing.distance+bearing.yaw));
  }
});

test('long foot steps stop at the pond, the café wall and the Taivani building',()=>{
  assert.ok(foot([-78,398],[-78,345]).z>385);
  assert.ok(foot([563,144],[563,126]).z>131);
  assert.ok(foot([-80,340],[-80,312]).z>333);
});

test('pinning a destination keeps the active battle, gear, camera and route until Turi crosses on foot',()=>{
  const s=begin(0,false,{...preset('free'),count:30,district:2});
  const t=s.tour, camera=s.session.camera, crowd=s.session.crowd, inventory=s.duel.player;
  inventory.selected='chalk';
  inventory.ammo.chalk=7;
  const supply=t.supplies;
  assert.equal(guideDistrict(s,1),true);
  assert.equal(t.walking,false);
  assert.equal(s.session.crowd,crowd);
  assert.equal(s.duel.player,inventory);
  assert.equal(guideDistrict(s,99),false);
  assert.equal(t.destination,1);
  let crossed=false;
  for(let k=0;k<3600 && t.district!==1;k++) {
    const yaw=t.next.yaw-camera.yaw;
    step(s,{x:Math.sin(yaw),y:Math.cos(yaw),sprint:true},1/60);
    if (t.walking) {
      assert.equal(t.kit,'chalk');
      assert.equal(t.destination,1);
      crossed=true;
    }
  }
  assert.ok(crossed);
  assert.equal(t.district,1);
  assert.equal(t.joinSerial,1);
  assert.equal(t.walking,false);
  assert.equal(s.duel.player.selected,'chalk');
  assert.equal(s.duel.player.ammo.chalk,7);
  assert.equal(s.session.camera,camera);
  assert.equal(t.supplies,supply);
  assert.equal(t.life.records[2].crowd,crowd);
  assert.equal(t.guided,false);
  assert.equal(s.outcome,'');
});
