import assert from 'node:assert/strict';
import test from 'node:test';
import { createStreetObstaclesView } from '../webapp/src/games/tiranastreets-november/revolucion/streetObstaclesView.ts';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { updateObstacles } from '../webapp/src/games/tiranastreets-november/revolucion/streetObstacles.mjs';

test('the real street wave warns before the solid bin appears and clears on expiry',t=>{
  const s=begin(0,false,preset('free'));
  const view=createStreetObstaclesView();
  t.after(()=>view.dispose());
  const {group}=view;
  group.position.y=.175;
  const advance=dt=>{
    s.elapsed+=dt;
    updateObstacles(s,dt);
    view.update(s,false);
  };
  advance(2.95);
  assert.equal(group.visible,false);
  assert.equal(group.children.length,0);
  advance(.55);
  const [event]=s.duel.obstacles;
  const icon=group.getObjectByName('Bin warning');
  const air=group.getObjectByName('Bin atmosphere');
  const body=group.getObjectByName('Street bin');
  assert.deepEqual(group.position.toArray(),[event.x,.175,event.z]);
  assert.ok(icon.visible && !body.visible && !air.visible);
  assert.equal(icon.material.uniforms.progress.value,event.age/event.warn);
  advance(event.warn);
  assert.ok(!icon.visible && body.visible && air.visible);
  body.geometry.computeBoundingBox();
  const {min,max}=body.geometry.boundingBox;
  assert.ok(Math.abs(min.y)<.001 && Math.abs(max.y-1.4)<.02);
  assert.ok(Math.abs(max.x-min.x-1.45)<.025 && Math.abs(max.z-min.z-1.12)<.025);
  assert.ok(new Set(body.geometry.attributes.color.array).size>16);
  for(const attr of Object.values(body.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  assert.equal(group.children.filter(m=>m.visible).length,3);
  advance(event.life-event.age);
  assert.equal(s.duel.obstacles.length,0);
  assert.equal(group.visible,false);
});

test('fixed-time haze, embers and reflected glow stay paused, with a still reduced-motion mode',t=>{
  const view=createStreetObstaclesView();
  t.after(()=>view.dispose());
  const item={id:1,x:-3.5,z:-7,age:4,life:12,warn:2,active:true};
  const s={elapsed:7,duel:{obstacles:[item]}};
  const before=structuredClone(s);
  view.update(s,false);
  const air=view.group.getObjectByName('Bin atmosphere');
  const ground=view.group.getObjectByName('Bin footprint');
  const {time,heat}=air.material.uniforms;
  const count=air.geometry.instanceCount;
  const stamp=time.value;
  assert.ok(count>0 && count<=48);
  assert.equal(ground.material.uniforms.heat.value,1);
  view.update(s,false);
  assert.deepEqual(s,before);
  assert.equal(time.value,stamp);
  s.elapsed+=.2;
  item.age+=.2;
  view.update(s,false);
  assert.ok(time.value>stamp);
  view.update(s,true);
  const still=time.value;
  assert.ok(air.geometry.instanceCount<count);
  for(let i=0;i<air.geometry.instanceCount;i++)
    assert.ok(air.geometry.attributes.sampleData.getX(i)<3,'no flying embers');
  s.elapsed+=1;
  item.age+=1;
  view.update(s,true);
  assert.equal(time.value,still);
  assert.ok(heat.value>0 && heat.value<1);
  item.age=item.life-.03;
  view.update(s,false);
  assert.ok(heat.value<.05);
  item.age=item.life;
  view.update(s,false);
  assert.equal(view.group.visible,false);
});

test('cancelled warnings reuse the same resources on the next wave and release each only once',()=>{
  const view=createStreetObstaclesView();
  const item={id:1,x:3.5,z:-7,age:0,life:12,warn:2,active:false};
  const s={elapsed:3,duel:{obstacles:[item]}};
  view.update(s,false);
  const pool=[...view.group.children], resources=new Set();
  for(const mesh of pool) {
    resources.add(mesh.geometry);
    resources.add(mesh.material);
    const tex=mesh.material.uniforms?.grain?.value;
    if(tex)resources.add(tex);
  }
  for(const r of resources) r.addEventListener('dispose',()=>assert.ok(resources.delete(r)));
  s.duel.obstacles.length=0;
  view.update(s,false);
  assert.equal(view.group.visible,false);
  s.duel.obstacles.push({...item,id:2,x:-3.65,age:3,active:true});
  view.update(s,false);
  assert.equal(view.group.position.x,-3.65);
  assert.ok(pool.every((m,i)=>m===view.group.children[i]));
  view.dispose();
  view.dispose();
  view.update(s,false);
  assert.equal(view.group.children.length,0);
  assert.equal(view.group.visible,false);
  assert.equal(resources.size,0);
});
