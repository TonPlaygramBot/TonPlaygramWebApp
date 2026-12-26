import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import ts from 'typescript';
import {
  BALL_RADIUS, createMatch, neutralInput, advance, returnDelay,
  setInput, side, shotPlan
} from '../shared/tennis/engine.js';

const bundle = await build({
  stdin: {
    contents: `export * from './courtRead'; export { BallProjection, playerCamera } from './camera'; export {holdOffset} from './athlete';
      export {TennisAudio,courtMix} from './audio'; export {buildStadium,stadiumSkyGeometry} from './stadium';
      export {Group,Mesh,PerspectiveCamera,MeshBasicMaterial,BackSide,Raycaster} from 'three'; export {TennisRenderer} from './render'; export {athleteUrl} from './assetLoader';`,
    resolveDir: fileURLToPath(new URL('../webapp/src/games/tennis', import.meta.url))
  },
  bundle: true, platform: 'node', format: 'esm', write: false
});
const { incomingBounce, placementGuide, launchSpeed, nextSwingId, holdOffset, TennisAudio, courtMix,
  buildStadium, stadiumSkyGeometry, Group, Mesh, MeshBasicMaterial, BackSide, Raycaster, PerspectiveCamera, BallProjection, playerCamera, TennisRenderer, athleteUrl } = await import('data:text/javascript;base64,' +
    Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('generated JavaScript and the shared Tennis TypeScript engine agree',()=>{
  const src = ext => readFileSync(new URL('../shared/tennis/engine.'+ext,import.meta.url),'utf8');
  assert.equal(src('js').split('\n').slice(1).join('\n'), ts.transpileModule(src('ts'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}
  }).outputText);
});

function incoming(seat) {
  const state=createMatch({ai:false});
  state.phase='rally'; state.rally=2;
  state.players[seat].x=0;
  state.players[seat].z=10.6*side(seat);
  Object.assign(state.ball,{x:0,y:1.4,z:-8*side(seat),vx:0,vy:13,vz:9*side(seat),
    last:1-seat,serve:false,bounces:0});
  return state;
}
test('a deliberate high-lob return lasts through the unreachable arc, still requiring physical contact',()=>{
  for(const seat of [0,1]){
    const s=incoming(seat);
    assert.ok(returnDelay(s,seat)>1.5 && returnDelay(s,seat)<=1.8);
    setInput(s,seat,{...neutralInput(),swing:1,shot:'topspin'});
    advance(s,1);
    assert.ok(s.players[seat].queued>s.time);
    assert.equal(s.ball.last,1-seat);
    advance(s,1);
    assert.equal(s.ball.last,seat);
    assert.deepEqual(s.events.filter(e=>e.type==='hit').map(e=>e.label),['topspin']);
    assert.equal(s.players[seat].queuedInput,null);
    const miss=incoming(seat);
    miss.players[seat].x=miss.players[seat].targetX=5;
    setInput(miss,seat,{...neutralInput(),swing:1,assist:false});
    for(let i=0;i<4;i++)advance(miss,1);
    assert.equal(miss.events.some(e=>e.type==='hit'),false);
    const volley=incoming(seat);
    volley.ball.vy=2;volley.ball.vz=side(seat)*22;
    assert.equal(returnDelay(volley,seat),0);
  }
});
test('only the receiver sees a first-bounce ring, grounded in the actual trajectory',()=>{
  for(const seat of [0,1]){
    const s=incoming(seat);
    const site=incomingBounce(s,seat);
    const speed=launchSpeed(s);
    assert.equal(incomingBounce(s,1-seat),null);
    advance(s,.7);
    assert.equal(launchSpeed(s),speed);
    const next=incomingBounce(s,seat);
    assert.ok(Math.abs(next.z-site.z)<1e-7);
    assert.ok(Math.abs(next.seconds-(site.seconds-.7))<1e-7);
    advance(s,1); advance(s,site.seconds-1.7+.0001);
    assert.ok(Math.abs(s.ball.z-site.z)<.002);
    assert.equal(incomingBounce(s,seat),null);
    assert.equal(launchSpeed(s),null);
    const low=incoming(seat);
    Object.assign(low.ball,{z:-side(seat),y:.73,vy:0});
    assert.equal(incomingBounce(low,seat),null);
  }
});
test('service targets are pure, respect the diagonal and agree with the first bounce',()=>{
  for(const seat of [0,1]){
    const s=createMatch({ai:false});
    if(seat===1){
      s.score.server=1;
      s.players[1].x=-1.8;s.players[1].z=-12.4;
      s.ball.last=1;
    }
    const input={...neutralInput(),power:.48,swing:1};
    const snapshot=structuredClone(s);
    const plan=shotPlan(s,seat,input,true);
    assert.equal(placementGuide(s,seat,input).inside,true);
    assert.equal(placementGuide(s,seat,{...input,placement:{x:side(seat)*2,z:-side(seat)*4}}).inside,false);
    assert.deepEqual(s,snapshot);
    setInput(s,seat,input);
    assert.ok(holdOffset(s)>0);
    advance(s,.4);
    assert.equal(holdOffset(s),0);
    assert.equal(placementGuide(s,seat,null).x,plan.x);
    advance(s,.3);
    const predicted=incomingBounce(s,1-seat);
    assert.ok(Math.abs(predicted.x-plan.x)<1e-6);
    assert.ok(Math.abs(predicted.z-plan.z)<1e-6);
    assert.ok(s.ball.y>BALL_RADIUS);
  }
});
test('rejoining a match starts beyond the latest acknowledged stroke without rolling pending input back',()=>{
  const state=createMatch({ai:false});
  state.players[1].swingId=14;
  assert.equal(nextSwingId(state,0,0),1);
  assert.equal(nextSwingId(state,1,0),15);
  assert.equal(nextSwingId(state,1,21),22);
});
test('audio distinguishes surfaces and strokes and ignores repeated snapshots',()=>{
  const audio=new TennisAudio(),samples=[];
  audio.sample=(event,rate)=>samples.push([event,rate]);
  let id=0;
  for(const surface of ['clay','grass','hard']){
    const events=[{type:'bounce',seat:1,id:++id,label:'Bounce'}];
    audio.events(events,surface);audio.events(events,surface);
  }
  for(const label of ['flat','topspin','slice','lob'])
    audio.events([{type:'hit',seat:0,id:++id,label}]);
  assert.equal(samples.length,7);
  assert.equal(new Set(samples.slice(0,3).map(e=>e[1])).size,3);
  assert.equal(new Set(samples.slice(3).map(e=>e[1])).size,4);
});
test('one shared fan batch fits the outdoor stands, with bounded draws and low-mode fallback',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>null})};
  try{
    const stadium=buildStadium(new Group(),false);
    const people=stadium.fans.group.children[0];
    assert.ok(people.isInstancedMesh);
    assert.ok(people.count>120&&people.count<=240, String(people.count));
    const draws=[];
    stadium.group.traverse(o=>{if(o.isMesh)draws.push(o.name);});
    assert.ok(draws.length<46, String(draws.length));
    stadium.fans.dispose();
    assert.equal(stadium.fans.group.parent,null);
    assert.equal(buildStadium(new Group(),true).fans,null);
  }finally{
    if(previous)globalThis.document=previous;
    else delete globalThis.document;
  }
});

test('online seat assignment moves the decoded Turi rig, disposes the previous opponent and recolours both rackets',()=>{
  const actors=[0,1].map(n=>({
    root:new Group(),model:new Group(),marker:new Mesh(),hoop:new Mesh().material,
    rig:{contact:{at:1}},asset:athleteUrl(n,0)
  }));
  for(const actor of actors)actor.root.add(actor.model);
  const local=actors[0].model, old=actors[1].model, originalRig=actors[0].rig;
  const loads=[];
  const view={seat:0,actors,detailedEpoch:0,
    clearDetailedLocalAppearance:TennisRenderer.prototype.clearDetailedLocalAppearance,
    loadActorModel(actor,n){
    if(actor.asset!==athleteUrl(n,this.seat))loads.push(n);
  }};
  TennisRenderer.prototype.setLocalSeat.call(view,1);
  assert.equal(view.detailedEpoch,1);
  assert.equal(actors[1].model,local);
  assert.equal(actors[1].rig,originalRig);
  assert.equal(actors[1].rig.contact,undefined);
  assert.equal(local.parent,actors[1].root);
  assert.equal(old.parent,null);
  assert.equal(actors[0].model,null);
  assert.equal(actors[1].hoop.color.getHex(),0xdcff47);
  assert.equal(actors[0].hoop.color.getHex(),0xff8168);
  assert.deepEqual(loads,[0]);
});


test('positional court audio follows the local end and only plays one sound per contact',()=>{
  const right=courtMix(0,{x:3,z:11});
  assert.ok(right.pan>0);
  assert.deepEqual(courtMix(1,{x:-3,z:-11}),right);
  const far=courtMix(0,{x:-3,z:-11});
  assert.ok(far.gain<right.gain && far.pan<0);
  const audio=new TennisAudio(), contacts=[];
  audio.sample=(name,rate,position)=>contacts.push([name,position]);
  const state=createMatch();
  const events=[{type:'serve',seat:0,id:1,label:'flat'},{type:'bounce',seat:0,id:2,label:''}];
  audio.events(events,'grass',state);
  audio.events(events,'grass',state);
  assert.deepEqual(contacts,[['hit',state.players[0]],['bounce',state.ball]]);
});

test('only live incoming shots request edge hints and disabling guides clears them', () => {
  const camera = new PerspectiveCamera(64, 360 / 576, 0.1, 160);
  const state = incoming(0);
  const ball = new Mesh();
  ball.position.set(4, 1, -0.75);
  playerCamera(camera, 0, { x: 0, z: 1.8 }, 10, 'eyes');
  const marker = { hidden: true, style: {} };
  const view = {
    camera, ball, ballEdge: marker, seat: 0, guides: true,
    viewport: { x: 360, y: 576 },
    ballProjection: new BallProjection()
  };
  const track = (live = true) => TennisRenderer.prototype.trackRallyBall.call(view, state, live);
  track();
  assert.equal(marker.hidden, false);
  assert.match(marker.style.transform, /^translate3d\(339px,/);
  track(false);
  assert.equal(marker.hidden, true);
  track();
  view.guides = false;
  track();
  assert.equal(marker.hidden, true);
  view.guides = true;
  state.ball.last = 0;
  track();
  assert.equal(marker.hidden, true);
  state.ball.last = 1;
  track();
  assert.equal(marker.hidden, false);
  ball.position.set(0, 1, -6);
  track();
  assert.equal(marker.hidden, true);
  ball.position.set(4, 1, -0.75);
  track();
  state.phase = 'point';
  track();
  assert.equal(marker.hidden, true);
});

test('portrait POV has uninterrupted sky above the skyline in both directions',()=>{
  const sky=new Mesh(stadiumSkyGeometry(),new MeshBasicMaterial({side:BackSide}));
  sky.position.y=17;
  sky.updateMatrixWorld();
  const ray=new Raycaster();
  for(const aspect of [360/800,390/844,430/932])for(const seat of [0,1]){
    const camera=new PerspectiveCamera(39,aspect,.1,160);
    playerCamera(camera,seat,{x:3.8,z:seat?-5.4:5.4},1,'eyes');
    for(const x of [-.98,0,.98]){
      ray.setFromCamera({x,y:.99},camera);
      const [cap]=ray.intersectObject(sky);
      assert.ok(cap && cap.distance<camera.far);
      assert.ok(Math.abs(cap.uv.y-1)<1e-5);
      ray.setFromCamera({x,y:.1},camera);
      const [horizon]=ray.intersectObject(sky);
      assert.ok(horizon && horizon.uv.y>.1 && horizon.uv.y<.9);
    }
  }
  sky.geometry.dispose();
  sky.material.dispose();
});
