import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {HumanoidAnimation} from '../webapp/src/games/tiranastreets-november/street-career/humanoidAnimation.mjs';

async function citizen(seed=0) {
  const data=await readFile(new URL('../webapp/public/assets/tirana-streets/population/citizen-2.glb',import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const gltf=await loader.parseAsync(Uint8Array.from(data).buffer,'');
  const root=new T.Group(),offset=new T.Group();
  const box=new T.Box3().setFromObject(gltf.scene),scale=1.76/(box.max.y-box.min.y);
  offset.position.y=-box.min.y*scale;offset.scale.setScalar(scale);
  root.add(offset);offset.add(gltf.scene);
  const pose=new HumanoidAnimation(root,gltf.scene,gltf.animations,seed);
  const n={health:100,kind:'civilian',motion:'walk',speed:0,anim:'idle'};
  const hand=side=>root.getObjectByName(side+'Hand').getWorldPosition(new T.Vector3());
  const advance=(count,from)=>{for(let i=1;i<=count;i++)pose.update(n,from+i/60,1/60);};
  return {root,pose,n,hand,advance};
}

test('the actual citizen rig raises one hand and blends back to the walking pose',async()=>{
  const {pose,n,hand,advance}=await citizen();
  advance(60,0);
  const idle=hand('Right');
  n.behavior='greet-bus';advance(60,1);
  const high=hand('Right');
  assert.ok(high.y>idle.y+.5&&high.y>hand('Left').y+.5);
  advance(18,2);
  assert.ok(hand('Right').distanceTo(high)>.025);
  Object.assign(n,{anim:'walk',speed:1.2,behavior:'walk'});
  const last=hand('Right');advance(1,2.3);
  assert.ok(hand('Right').distanceTo(last)<.18);
  advance(60,2.32);
  assert.ok(hand('Right').y<high.y-.4);
  pose.dispose();
});

test('café gestures follow the conversation and stop during interruptions',async()=>{
  for(const [reply,side] of [[false,'Right'],[true,'Left']]){
    const {pose,n,hand,advance}=await citizen(71);
    Object.assign(n,{role:'cafe-guest',cafePair:0,cafeReply:reply,behavior:'chat'});
    const start=reply?.7:0;
    advance(28,start);
    assert.ok(hand(side).y-hand(reply?'Right':'Left').y>.17,'only the current speaker gestures');
    assert.ok(hand(side).z>.16);
    n.behavior='wait';
    advance(60,start+6.65);
    assert.ok(hand(side).y<1.02,'a waiting guest does not repeat the gesture');
    pose.pedestrianTravel(0,true,true);
    n.behavior='chat';
    advance(28,start+14.4);
    assert.ok(hand(side).y<1.02,'reduced motion retains the small head nod alone');
    pose.dispose();
  }
});

test('citizen stride follows rendered travel and leaves the planted sole level',async()=>{
  const make=async(seed,scale)=>{
    const {pose,root,n}=await citizen(seed);
    root.scale.setScalar(scale);
    Object.assign(n,{speed:1.4,anim:'walk'});
    const shoe=root.getObjectByName('LeftFoot'),neutral=shoe.getWorldQuaternion(new T.Quaternion());
    let previous,peak=0,contacts=0;
    for(let i=1;i<=180;i++){
      root.position.z+=n.speed/60;
      pose.pedestrianTravel(n.speed/60,false);
      pose.update(n,i/60,1/60);
      const p=shoe.getWorldPosition(new T.Vector3());
      if(i>60&&pose.walkPhase>.06&&pose.walkPhase<.32){
        peak=Math.max(peak,Math.abs(p.z-previous.z));
        assert.ok(neutral.angleTo(shoe.getWorldQuaternion(new T.Quaternion()))<.004);
        contacts++;
      }
      previous=p;
    }
    assert.ok(contacts>15&&peak<.001,'planted sole drift '+peak);
    const phase=pose.walkPhase;
    pose.pedestrianTravel(12,true);
    pose.update(n,3.1,.1);
    assert.equal(pose.walkPhase,phase,'teleport cannot create a phantom step');
    pose.dispose();
    return phase;
  };
  assert.notEqual(await make(11,.94),await make(555,.94),'neighbors walk out of sync');
  await make(555,1.05);
});
