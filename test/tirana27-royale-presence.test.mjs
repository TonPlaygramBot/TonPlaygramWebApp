import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from '../webapp/node_modules/three/examples/jsm/utils/SkeletonUtils.js';
import { fitRoyaleWardrobe } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleWardrobe.mjs';
import { stepRoyaleWeightTransfer } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleGroundMotion.mjs';
import { RoyalePresence } from '../webapp/src/games/tiranastreets-november/battle-royale/royalePresence.mjs';
import { ROYALE_CATALOGUE, ROYALE_HUMANS, ROYALE_RESERVES, royaleAppearance } from '../webapp/src/games/tiranastreets-november/battle-royale/royaleHumanRoster.mjs';
import { HumanoidAnimation } from '../webapp/src/games/tiranastreets-november/street-career/humanoidAnimation.mjs';
import { royaleOpponentPose } from '../webapp/src/games/tiranastreets-november/street-career/royaleHeldMotion.mjs';
import { humanoidPalmPoint } from '../webapp/src/games/tiranastreets-november/street-career/humanoidHands.mjs';
import { humanoidBones } from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';

const loader = new GLTFLoader();
loader.register(()=>({name:'SKIP_IMAGE_DECODE',loadTexture:async()=>new T.Texture()}));
async function source(asset) {
  const bytes=await readFile(new URL('../webapp/public'+asset.url,import.meta.url));
  const g=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  // SharedHumans validates the original skin bounds before cloning. The
  // two imported armatures rely on those cached, transformed bounds.
  new T.Box3().setFromObject(g.scene);
  return g;
}
function instance(g) {
  const root=new T.Group(), model=clone(g.scene), facing=new T.Group(), scale=new T.Group();
  const bones=humanoidBones(model);
  facing.add(model);
  const loc=name=>bones.get(name).getWorldPosition(new T.Vector3());
  if(loc('leftarm').x<loc('rightarm').x)facing.rotation.y=Math.PI;
  const bounds=new T.Box3().setFromObject(facing),center=bounds.getCenter(new T.Vector3());
  const factor=1.76/(bounds.max.y-bounds.min.y);
  scale.position.set(-center.x*factor,-bounds.min.y*factor,-center.z*factor);
  scale.scale.setScalar(factor);
  root.add(scale);scale.add(facing);root.updateMatrixWorld(true);
  return {model,root,bones,loc};
}

test('travel, recovery and step rhythm use elapsed time and reset across discontinuities',()=>{
  const fatigue=[];
  for(const hz of [10,30,60,120]){
    const motion=new RoyalePresence(45);
    for(let i=1;i<=hz;i++) {
      motion.travel(1/hz,0,0,1/hz,false);
      motion.step({royaleExertion:'recover'},1,i/hz,1/hz,0);
    }
    assert.ok(motion.side>.99 && motion.forward<.01);
    assert.ok(motion.fatigue>.98);
    fatigue.push([motion.phase,motion.fatigue]);
    motion.travel(0,0,0,0,true);
    assert.deepEqual([motion.side,motion.forward,motion.turn],[0,1,0]);
  }
  for(const [phase,f] of fatigue)assert.ok(Math.abs(phase-fatigue[0][0])+Math.abs(f-fatigue[0][1])<1e-10);
});

test('stride consumes rendered travel once even when skeleton ticks are skipped',()=>{
  const full=new RoyalePresence(73),sparse=new RoyalePresence(73);
  for(let i=1;i<=12;i++){
    const dx=i<=6?.02:0,dz=i>6?.02:0;
    for(const m of [full,sparse])m.travel(dx,dz,0,1/60,false);
    full.step({},1.2,i/60,1/60,0);
  }
  sparse.step({},1.2,.2,.2,0);
  assert.ok(Math.abs(full.phase-sparse.phase)<1e-10);
  const stopped=sparse.phase;
  sparse.step({},1.2,.3,.1,0);
  assert.equal(sparse.phase,stopped,'filtered speed cannot drive a blocked foot');
  sparse.travel(0,.05,0,.03,false);
  sparse.travel(0,25,0,.03,true);
  sparse.step({},1.2,.4,.1,0);
  assert.equal(sparse.phase,stopped,'placement discards travel queued before a snap');
});

// Match updates every eight 60 Hz frames. SharedHumans damps the displayed
// root, then filters its speed a second time before sampling the skeleton.
function presentedRun(hz,seconds,speed,draw) {
  const dt=1/hz,alpha=1-Math.exp(-18*dt);
  let goal=0,z=0,filtered=0;
  for(let i=0;i<hz*seconds;i++) {
    if(i%(hz/7.5)===0)goal+=speed/7.5;
    const dz=(goal-z)*alpha;
    z+=dz;
    filtered+=(Math.min(10,dz/dt)-filtered)*alpha;
    draw(i+1,z,dz,dt,filtered);
  }
}

test('a steady simulation stride survives uneven render travel and sparse pose updates',()=>{
  for(const hz of [30,60,120])for(const speed of [1.6,4.5,6.8]){
    const near=new RoyalePresence(71),far=new RoyalePresence(71),actor={speed,health:100};
    const start=near.phase;
    presentedRun(hz,2,speed,(frame,z,dz,dt,filtered)=>{
      for(const m of [near,far])m.travel(0,dz,0,dt,false);
      near.step(actor,filtered,frame*dt,dt,0);
      assert.equal(near.brake+near.push,0,'steady gait must not repeatedly brake');
      if(frame%(hz/10)!==0)return;
      far.step(actor,filtered,frame*dt,.1,0);
      assert.ok(Math.abs(far.phase-near.phase)<1e-9);
      assert.ok(Math.abs(near.phase-(start+2*Math.PI*z/near.stride)%(2*Math.PI))<1e-9);
    });
  }
});

test('braking responds once to the actual stop, then settles without a phantom restart',()=>{
  const m=new RoyalePresence(62);
  presentedRun(60,1,4.5,(frame,z,dz,dt,filtered)=>{
    m.travel(0,dz,0,dt,false);
    m.step({speed:4.5},filtered,frame*dt,dt,0);
  });
  const stride=m.stride,phase=m.phase;
  m.step({speed:0},2.9,1,0,0);
  assert.equal(m.brake,0,'a paused pose cannot consume the stop');
  m.step({speed:0},2.9,1,1/60,0);
  assert.ok(m.brake>.9&&m.stride>stride*.85,'the last step keeps its reach');
  for(let i=1;i<40;i++)m.step({speed:0},2.9-i*.05,1+i/60,1/60,0);
  assert.ok(m.brake<.02&&m.strength<.001&&m.push===0);
  assert.equal(m.phase,phase);
});

test('Royale response uses the match clock, including skipped poses, first sight and round resets',()=>{
  const m=new RoyalePresence(23), n={health:100,anim:'run'};
  m.response(n,1,true);
  n.health=82;
  m.response(n,1.1);
  m.response(n,1.19);
  const peak=m.impact;
  assert.ok(peak>.95,'movement did not mask the hit');
  m.response(n,1.19);
  assert.equal(m.impact,peak);
  n.health=96;
  m.response(n,1.72);
  assert.equal(m.impact+m.catch,0,'healing cannot create another hit');
  n.health=0;
  m.response(n,2);
  m.response(n,2.32);
  assert.ok(m.drop>.4&&m.drop<.6&&m.settle<.05);
  m.response(n,3);
  assert.equal(m.drop*m.settle,1);
  assert.ok(m.pending,'an off-screen elimination still needs the final pose');
  const late=new RoyalePresence(23);
  late.response(n,4,true);
  assert.equal(late.settle,1,'entering the visible set cannot replay an elimination');
  n.health=100;
  m.response(n,0);
  assert.equal(m.drop+m.impact+m.settle,0);
  n.health=0;
  m.response(n,.2,false,true);
  assert.equal(m.settle,1,'reduced motion skips the fall');
});

for(const asset of ROYALE_CATALOGUE) test(asset.label+' keeps its bind pose, stable movement and independent materials', async()=>{
  const g=await source(asset),a=instance(g),b=instance(g);
  const {root,model,bones,loc}=a;
  const template=[];
  g.scene.traverse(o=>{if(o.isMesh)template.push([o,o.geometry,o.material]);});
  const restore=fitRoyaleWardrobe(root,model,asset.id,7);
  const release=fitRoyaleWardrobe(b.root,b.model,asset.id,8,true);
  assert.notEqual(root.userData.royaleKit,b.root.userData.royaleKit);
  let originalDress;
  model.traverse(o=>{if(o.geometry?.attributes.kitRest)originalDress=o.geometry;});
  let disposed=0;
  if(asset.id==='royale-adrian'||asset.id==='royale-maya'){
    assert.ok(originalDress);
    const hair=model.getObjectByName(asset.id==='royale-adrian'?'Hair_Buzzed':'Hair_Buns');
    assert.ok(hair.skeleton.bones.includes(bones.get('head')),'hair follows the same head as the eyes');
    assert.equal(originalDress.attributes.kitRest.count,originalDress.attributes.position.count);
    assert.ok(originalDress.attributes.kitRest.array.every(Number.isFinite));
    originalDress.addEventListener('dispose',()=>disposed++);
    let shared=false;
    b.model.traverse(o=>{if(o.geometry===originalDress)shared=true;});
    assert.equal(shared,true);
  }
  const animation=new HumanoidAnimation(root,model,g.animations,42);
  animation.royaleTravel(0,0,0,0,true);
  const bot={avatarId:asset.id,kind:'royale-opponent',health:100};
  if(!animation.locomotion.walk){
    // Verify actual ankle positions on the translated skin, including
    // intermediate twist joints on the MakeHuman calf chains.
    bot.anim='walk';
    const bind=bones.get('leftfoot').position.clone();
    for(const speed of [1.6,-1.6,4.5]){
      let measured=0,peak=0,previous;
      for(let i=1;i<=120;i++){
        const dz=speed/60;
        root.position.z+=dz;
        animation.royaleTravel(0,dz,0,1/60,false);
        animation.update(bot,i/60,1/60,Math.abs(speed),0);
        const foot=loc('leftfoot'),m=animation.presence;
        const phase=m.phase/(2*Math.PI);
        if(i>48&&phase>.09&&phase<m.stance-.08){
          measured++;
          peak=Math.max(peak,Math.hypot(foot.x-previous.x,foot.z-previous.z));
        }
        assert.ok(bones.get('leftfoot').position.distanceTo(bind)<1e-8);
        previous=foot;
      }
      assert.ok(measured>8&&peak<.004,'planted shoe drift '+peak+' at '+speed);
    }
    // Check the actual skeleton at the live decision cadence. Both
    // samples must be in the support interval to exclude toe-off.
    const tilt={pitch:0,roll:0},runner={...bot,speed:4.5,anim:'run'};
    animation.royaleTravel(0,0,0,0,true);
    let prior,priorPhase=0,samples=0,slip=0;
    presentedRun(60,3,runner.speed,(frame,z,dz,dt,filtered)=>{
      root.position.z=z;
      stepRoyaleWeightTransfer(tilt,0,dz/dt,0,dt);
      root.rotation.set(tilt.pitch,0,tilt.roll,'YXZ');
      animation.royaleTravel(0,dz,0,dt,false);
      animation.update(runner,frame*dt,dt,filtered,0);
      const foot=loc('leftfoot'),motion=animation.presence,phase=motion.phase/(2*Math.PI);
      if(frame>60&&phase>priorPhase&&priorPhase>.04&&phase<motion.stance-.04){
        slip+=Math.hypot(foot.x-prior.x,foot.z-prior.z);
        samples++;
      }
      prior=foot;
      priorPhase=phase;
    });
    assert.ok(samples>12&&slip/samples<.004,'mean ankle slip '+slip/samples);
    root.rotation.set(0,0,0);
    root.position.z=0;
    animation.royaleTravel(0,0,0,0,true);
  }
  const start=bones.get('head').quaternion.clone();
  let low=Infinity,high=-Infinity;
  for(let i=0;i<54;i++){
    const run=i<24,lowPose=i>=42;
    bot.anim=run?'run':lowPose?'crouch':'idle';
    bot.royaleExertion=run?'burst':'recover';
    animation.royaleTravel(run?.12:0,0,0,1/30,false);
    animation.update(bot,i/30,1/30,run?4.2:0,lowPose?1:0);
    const foot=loc('leftfoot');
    low=Math.min(low,foot.x);high=Math.max(high,foot.x);
    assert.ok(foot.toArray().every(Number.isFinite));
    assert.ok(loc('head').y>loc('hips').y+.22);
    assert.deepEqual(root.position.toArray(),[0,0,0]);
  }
  assert.ok(high-low>.025);
  assert.ok(start.angleTo(bones.get('head').quaternion)>.008);
  assert.ok(animation.presence.fatigue>.9);
  // Exercise both abrupt braking and a stationary turn on every imported
  // skeleton. A pose update can move bones, but never the simulation root.
  let maxBrake=0,maxPivot=0,footClearance=0;
  for(let i=0;i<44;i++){
    const run=i<10,turn=i>=10&&i<29;
    bot.anim=run?'run':'idle';
    bot.royaleExertion=run?'run':'rest';
    bot.royaleNavigation=turn?'pivot':run?null:'yield';
    bot.royaleGlance=run||turn?0:.57;
    animation.royaleTravel(0,run?.15:0,Math.min(1.8,Math.max(0,i-10)*.1),1/30,false);
    animation.update(bot,2+i/30,1/30,run?4.5:0,0);
    maxBrake=Math.max(maxBrake,animation.presence.brake);
    maxPivot=Math.max(maxPivot,animation.presence.pivot);
    if(turn)footClearance=Math.max(footClearance,Math.abs(loc('leftfoot').y-loc('rightfoot').y));
    for(const key of ['leftfoot','rightfoot','hips','head','lefthand','righthand'])
      assert.ok(loc(key).toArray().every(Number.isFinite),key);
    assert.deepEqual(root.position.toArray(),[0,0,0]);
  }
  assert.ok(maxBrake>.8&&maxPivot>.9&&animation.presence.yield>.95);
  assert.ok(footClearance>.02,'turning transfers support to the other foot');
  // Animate a short relay hold and a single acknowledgement on all rigs,
  // including imported idle clips with independent foot controls.
  Object.assign(bot,{anim:'idle',royaleNavigation:null,royaleGlance:0,royaleAid:'sharing',royalePulse:0});
  let braced,maxNod=0,delta=0;
  for(let i=0;i<52;i++){
    if(i>=18){bot.royaleAid=null;bot.royalePulse=Math.max(0,1-(i-18)/30);}
    animation.royaleTravel(0,0,1.8,1/30,false);
    animation.update(bot,4+i/30,1/30,0,0);
    if(i===17){
      braced=bones.get('head').quaternion.clone();
      assert.ok(animation.presence.brace>.96);
      if(!animation.locomotion.idle)
        assert.ok(loc('lefthand').z-loc('leftarm').z>.28,'partner offers the lead hand');
    }
    if(i===28&&!animation.locomotion.idle)
      assert.ok(loc('lefthand').y-loc('righthand').y>.33,'one free hand rises with the nod');
    if(i>17)delta=Math.max(delta,bones.get('head').quaternion.angleTo(braced));
    maxNod=Math.max(maxNod,animation.presence.nod);
    for(const k of ['leftfoot','rightfoot','hips','head','lefthand','righthand'])
      assert.ok(loc(k).toArray().every(Number.isFinite),k);
    assert.deepEqual(root.position.toArray(),[0,0,0]);
  }
  assert.ok(maxNod>.8&&delta>.1,'acknowledge the completed hold');
  assert.ok(animation.presence.brace<.005&&animation.presence.nod<.05);

  // Sample the same layer the live renderer requests between distant
  // animation ticks. Keep a non-zero heading and translation throughout.
  root.position.set(26,3,-9);
  root.rotation.y=1.58;
  const local=name=>root.worldToLocal(loc(name));
  const draw=(time,snap=false)=>{
    animation.royaleTravel(0,0,root.rotation.y,1/30,snap);
    const needed=animation.royaleResponse(bot,time,snap);
    if(needed||bot.health>0)animation.update(bot,time,1/30,0,0);
    assert.deepEqual(root.position.toArray(),[26,3,-9]);
    assert.equal(root.rotation.y,1.58);
    return needed;
  };
  draw(6,true);
  bot.health=72;
  draw(6.1);
  const upright=local('head');
  draw(6.19);
  assert.ok(upright.distanceTo(local('head'))>.02,'visible upper-body response');
  draw(6.7);
  bot.health=0;
  draw(7);
  for(let i=1;i<=27;i++) {
    draw(7+i/30);
    for(const key of ['head','leftfoot','rightfoot','leftleg','rightleg','lefthand','righthand']) {
      const p=local(key);
      assert.ok(p.toArray().every(Number.isFinite)&&p.y>-.035,key+' above ground '+p.toArray());
    }
    if(i===13)assert.ok(local('head').y>.65&&local('head').y<1.22,'legs bend before the torso settles');
  }
  const down=local('head');
  assert.ok(down.y>.13&&down.y<.61&&down.z<-.48,down.toArray().join(','));
  assert.ok(local('leftfoot').z>.17&&local('rightfoot').z>.17);
  assert.ok(local('leftleg').x>local('rightleg').x,'knees stay in separate lanes');
  assert.equal(draw(8),false,'settled rig leaves the active animation budget');
  assert.ok(local('head').distanceTo(down)<1e-8);
  bot.health=100;
  draw(8.1);
  assert.ok(local('head').y>1.3,'a returning actor clears the settled pose');
  animation.dispose();
  assert.equal(root.getObjectByName('Royale · ankle endpoint'),undefined);
  restore();restore();
  assert.equal(disposed,0);
  release();release();
  if(originalDress)assert.equal(disposed,1);
  for(const [o,geometry,material] of template){
    assert.equal(o.geometry,geometry);
    assert.equal(o.material,material);
    assert.equal(o.geometry.attributes.kitRest,undefined);
  }
});

test('the active cast stays at five with two credited game-ready skins and one legacy appearance',async()=>{
  assert.equal(ROYALE_HUMANS.length,5);
  assert.deepEqual(ROYALE_RESERVES.map(x=>x.id),['royale-adrian']);
  assert.equal(new Set(ROYALE_CATALOGUE.map(x=>x.id)).size,6);
  for(const id of ['royale-field','royale-night']){
    const actor=ROYALE_HUMANS.find(x=>x.id===id);
    const bytes=await readFile(new URL('../webapp/public'+actor.url,import.meta.url));
    const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    assert.ok(bytes.length<3100000);
    assert.match(doc.asset.copyright,/MakeHuman.*Elvaerwyn.*Punkduck.*Mindfront.*CC-BY-4.0/);
    assert.ok(!doc.animations?.length);
    let triangles=0;
    for(const mesh of doc.meshes) for(const p of mesh.primitives){
      triangles+=doc.accessors[p.indices].count/3;
      assert.equal(doc.accessors[p.attributes.POSITION].count,doc.accessors[p.attributes.WEIGHTS_0].count);
    }
    assert.ok(triangles>20000 && triangles<30000);
    assert.ok(doc.images.length>=1);
  }
});

test('saved Operator opponents render as Field without changing the round or the roster',()=>{
  assert.ok(ROYALE_CATALOGUE.every(a=>!/operator/i.test([a.id,a.label,a.sourceId,a.url].join(' '))));
  for(const avatarId of ['operator','quaternius-operator','royale-operator']){
    const saved=Object.freeze({id:'saved-4',avatarId,kind:'royale-opponent',health:47,weapon:'pistol'});
    const display=royaleAppearance(saved);
    assert.deepEqual(display,{...saved,avatarId:'royale-field'});
    assert.equal(ROYALE_CATALOGUE.find(a=>a.id===display.avatarId)?.url,'/assets/tirana-streets/battle-royale/field.glb');
    assert.equal(saved.avatarId,avatarId);
    assert.equal(royaleAppearance(display),display);
  }
  const other={avatarId:'operator',kind:'civilian'};
  assert.equal(royaleAppearance(other),other);
  for(const {id:avatarId} of ROYALE_CATALOGUE){
    const current={kind:'royale-opponent',avatarId};
    assert.equal(royaleAppearance(current),current);
  }
});

test('the actual six Royale armatures keep both palms on the displayed grips through cover, stride and reload',async()=>{
 for(const asset of ROYALE_CATALOGUE){
  const g=await source(asset),{bones,model,root}=instance(g);
  const a=new HumanoidAnimation(root,model,g.animations,127);
  root.position.set(9,3,-11);root.rotation.y=.54;
  a.royaleTravel(0,0,.54,0,true);
  const n={avatarId:asset.id,kind:'royale-opponent',health:100,heading:.54};
  const dt=1/60;
  let time=0;
  try {
   for(const [weapon,duration] of [['polyPistol01Attack',1.4],['dragunovAttack',2.7]]){
    n.weapon=weapon;
    for(const anim of ['aim','run','cover','reload']){
     n.anim=anim;n.speed=anim==='run'?5:0;
     const low=anim==='cover'?1:0;
     time+=dt;
     n.reloadUntil=anim==='reload'?time+duration*.5:0;
     a.royaleTravel(0,n.speed*dt,.54,dt,false);
     a.royaleResponse(n,time,false);
     const held=royaleOpponentPose(n,time,0,dt,true,n.speed,low,a.royaleStridePhase);
     a.update(n,time,dt,n.speed,low,held);
     for(const side of ['left','right']){
      const palm=root.worldToLocal(humanoidPalmPoint(bones,side));
      assert.ok(palm.distanceTo(held[side])<.025,asset.id+' '+weapon+' '+anim+' '+side+' hand');
     }
    }
   }
  } finally { a.dispose(); }
 }
});

test('a moving opponent keeps the dominant palm planted while the other hand leaves and returns',async()=>{
 const asset=ROYALE_CATALOGUE[0],g=await source(asset),{bones,model,root}=instance(g);
 const a=new HumanoidAnimation(root,model,g.animations,127);
 const n={avatarId:asset.id,kind:'royale-opponent',health:100,heading:0,weapon:'polyPistol01Attack',
  speed:3.5,anim:'run',reloadUntil:1.4};
 const dt=1/30;
 let previous,minimum=Infinity,maximum=0;
 a.royaleTravel(0,0,0,0,true);
 try {
  for(let i=0;i<=42;i++) {
   const t=i*dt;
   root.position.z=n.speed*t;
   a.royaleTravel(0,n.speed*dt,0,dt,false);
   a.royaleResponse(n,t,false);
   const held=royaleOpponentPose(n,t,0,dt,false,n.speed,0,a.royaleStridePhase);
   a.update(n,t,dt,n.speed,0,held);
   const left=root.worldToLocal(humanoidPalmPoint(bones,'left'));
   const right=root.worldToLocal(humanoidPalmPoint(bones,'right'));
   assert.ok(right.distanceTo(held.right)<.01,'right palm stays on the weapon');
   if(previous)assert.ok(left.distanceTo(previous)<.069,'the handoff is continuous');
   previous=left;
   const gap=left.distanceTo(right);
   if(!i||i===42)assert.ok(gap<.06,'both hands meet at either end');
   minimum=Math.min(minimum,gap);maximum=Math.max(maximum,gap);
  }
  assert.ok(maximum-minimum>.17,'the offhand visibly releases and returns');
 } finally {a.dispose();}
});

test('Night shares the corrected helmet, anchored over the skull without shifting goggles or editing source buffers',async()=>{
 const asset=ROYALE_CATALOGUE.find(entry=>entry.id==='royale-night'),g=await source(asset);
 const a=instance(g),b=instance(g),shell=o=>o.model.getObjectByName('Batch_Ballistic_nylon');
 const original=shell(a).geometry,old=original.attributes.position.array.slice();
 const glass=a.model.getObjectByName('Batch_Smoked_glass').geometry;
 const release=fitRoyaleWardrobe(a.root,a.model,asset.id,1);
 const releaseB=fitRoyaleWardrobe(b.root,b.model,asset.id,2);
 const animation=new HumanoidAnimation(a.root,a.model,g.animations,127);
 let freed=0;
 try {
  const mesh=shell(a),{geometry,skeleton}=mesh;
  assert.notEqual(geometry,original);
  assert.equal(geometry,shell(b).geometry);
  geometry.addEventListener('dispose',()=>freed++);
  assert.equal(a.model.getObjectByName('Batch_Smoked_glass').geometry,glass);
  const head=skeleton.bones.findIndex(b=>b.name==='head');
  const check=()=>{
   const box=new T.Box3(),point=new T.Vector3();
   const {skinIndex}=geometry.attributes;
   for(let i=0;i<skinIndex.count;i++){
    if(skinIndex.getX(i)===head)box.expandByPoint(mesh.localToWorld(mesh.getVertexPosition(i,point)));
   }
   const offset=box.getCenter(point).sub(a.loc('head'));
   assert.ok(Math.hypot(offset.x,offset.z)<.018);
   assert.ok(offset.y>.114&&offset.y<.136);
  };
  check();
  animation.royaleTravel(0,0,0,0,true);
  const n={kind:'royale-opponent',health:100,avatarId:asset.id,anim:'aim',weapon:'polyPistol01Attack'};
  animation.update(n,1,1/30,0,0,royaleOpponentPose(n,1,0,1/30,true,0,0,0));
  a.root.updateMatrixWorld(true);
  check();
 } finally {animation.dispose();release();releaseB();}
 assert.equal(freed,1);
 assert.equal(shell(a).geometry,original);
 assert.deepEqual(original.attributes.position.array,old);
});
