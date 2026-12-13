import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { inside } from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import { CITY_SOURCE } from '../webapp/src/games/tirana-city-source/sourceData.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets-november/shared/centralWorld.mjs';
import { AID_POST, aidPostDistance } from '../webapp/src/games/tiranastreets-november/revolucion/aidPost.mjs';
import { createAidPost } from '../webapp/src/games/tiranastreets-november/revolucion/aidPostView.ts';
import { toLocal, toWorld, walkCity } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

const { x, z, yaw, district } = AID_POST;
const world = (u,v) => [x+u*Math.cos(yaw)+v*Math.sin(yaw), z-u*Math.sin(yaw)+v*Math.cos(yaw)];

test('Rinia canopy sits on open park ground and faces the mapped former Hotel Dajti', () => {
  const hotel = WORLD.buildings.find(b=>b.id === '236570684');
  assert.ok(inside(...world(0,70),hotel.p));
  const park = WORLD.parks.find(ring=>inside(x,z,ring));
  assert.ok(park);
  for (const u of [-2.84,0,2.84]) for (const v of [-4.2,-2,0]) {
    const [a,b] = world(u,v);
    assert.ok(inside(a,b,park));
    assert.ok(WORLD.buildings.every(building=>!inside(a,b,building.p)));
    assert.ok(CITY_SOURCE.trees.every(({p})=>Math.hypot(p[0]-a,p[1]-b)>5));
  }
});

test('short walking steps cross both boulevard pavements and return to the same district', () => {
  const target = toLocal(district,AID_POST);
  const start = {x:0,z:target.z};
  let player=start;
  assert.ok(aidPostDistance(toWorld(district,player)) > AID_POST.radius);
  for (const direction of [1,-1]) {
    for (let step=0; step<100; step++) {
      player=walkCity(district,player,{x:player.x+.2*direction,z:player.z},true);
    }
    const point=toWorld(district,player);
    if (direction>0) {
      assert.ok(aidPostDistance(point)<.15);
      assert.equal(point.y,AID_POST.y);
    } else assert.ok(Math.hypot(player.x-start.x,player.z-start.z)<1e-6);
  }
});

test('post batches its kit, culls two shared rigs, responds to treatment and releases owned resources once', t=>{
  const text=[];
  const ctx={
    fillRect(){}, fillText(value){text.push(value);}, beginPath(){}, moveTo(){},
    lineTo(){}, bezierCurveTo(){}, stroke(){}
  };
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({ getContext:()=>ctx })};
  t.after(()=>{if(previous===undefined) delete globalThis.document; else globalThis.document=previous;});
  const people=[], aid=[], cleanups=[];
  const post=createAidPost((role,seed)=>{
    assert.equal(role,'marcher');
    const person={group:new T.Group(),animate(){},outfit:{
      assign(id,helper){assert.ok(helper);},
      volunteer:{pose(status){aid.push(status.aiding);}},
      clear(){cleanups.push(seed);}
    }};
    people.push(person);
    return person;
  });
  const scene=new T.Scene();
  scene.add(post.group);
  post.update({x:x+240,z},0,false);
  assert.equal(post.group.visible,false);
  assert.equal(post.group.children.length,0);
  post.update({x:x+97,z},.2,false);
  assert.equal(post.group.visible,true);
  assert.deepEqual(text,['NDIHMA E PARË']);
  assert.equal(post.group.children.length,2);
  const [tent,signs]=post.group.children;
  assert.equal(people.length,0);
  assert.ok(tent.geometry.attributes.position.count<25000);
  const resources=[tent.geometry,tent.material,signs.geometry,signs.material,signs.material.map];
  const released=[];
  resources.forEach(obj=>obj.addEventListener('dispose',()=>released.push(obj)));
  post.update(AID_POST,1,true);
  assert.equal(people.length,2);
  assert.equal(aid.at(-1),0);
  post.update(AID_POST,1.001,true,true);
  assert.equal(aid.at(-1),1);
  for (let i=0;i<8;i++) {
    post.update({x:x+75,z},2+i,false);
    assert.ok(people.every(p=>!p.group.visible));
    post.update(AID_POST,2.5+i,false);
    assert.ok(people.every(p=>p.group.visible));
  }
  assert.equal(people.length,2);
  post.dispose();
  post.dispose();
  post.update(AID_POST,44,false);
  assert.equal(post.group.parent,null);
  assert.equal(post.group.children.length,0);
  assert.deepEqual(cleanups,[1]);
  assert.equal(released.length,resources.length);
  assert.ok(resources.every(obj=>released.includes(obj)));
});
