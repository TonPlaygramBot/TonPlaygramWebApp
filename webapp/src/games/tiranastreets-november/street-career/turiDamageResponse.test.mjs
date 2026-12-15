import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Bone,Group} from 'three';
import {TuriLookImpact} from './turiLookImpact.mjs';

test('Royale health loss without a timestamp produces one short response and respawn does not repeat it',()=>{
  for(const hz of [30,60,120]){
    const root=new Group(),chest=new Bone(),head=new Bone();
    root.add(chest);
    chest.add(head);
    const animator=new TuriLookImpact(root,new Map([['spine2',chest],['head',head]]));
    const pose=(time,health,lastDamage=-100)=>{
      chest.quaternion.identity();
      head.quaternion.identity();
      animator.update({health,time,lastDamage,enabled:true,onFoot:true,groundY:0,
        bodyYaw:0,lookYaw:0,dt:1/hz});
      return chest.rotation.x;
    };
    assert.ok(pose(1,100)===0);
    for(let i=0;i<=hz/2;i++){
      const pitch=pose(2+i/hz,80);
      if(i===hz/10)assert.ok(pitch<-.1);
      if(i>=.4*hz)assert.ok(pitch===0);
    }
    pose(3,0);
    pose(7,100,7);
    assert.ok(pose(7.1,100,7)>0);
    assert.ok(pose(7.5,100,7)===0);
    assert.deepEqual(root.position.toArray(),[0,0,0]);
  }
});
