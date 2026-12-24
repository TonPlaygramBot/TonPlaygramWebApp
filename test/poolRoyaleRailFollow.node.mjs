import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {framePoolRoyaleRailFollow, selectPoolRoyaleImpactView, measurePoolRoyaleRailContext} from '../webapp/src/pages/Games/poolRoyaleBankCamera.js';
const source=await readFile(new URL('../webapp/src/pages/Games/PoolRoyale.jsx', import.meta.url),'utf8');
const v=(x,y)=>new THREE.Vector2(x,y);
const createBroadcastCameras=source.slice(source.indexOf('function createBroadcastCameras('),source.indexOf('const createTripodBroadcastCamera'));
const rawResolver=source.slice(source.indexOf('        const resolveRailOverheadReplayCamera ='),source.indexOf('        const resolveReplayCameraView ='));
function fixture(scale){
  return new Function('THREE','TABLE_Y','BALL_R','PLAY_H','RAIL_OVERHEAD_REPLAY_FOV','baseSurfaceWorldY','scale',`
    ${createBroadcastCameras}
    const broadcastCamerasRef = { current: createBroadcastCameras({
      floorY: .2*scale, cameraHeight: 12*scale, shortRailZ: 9*scale, slideLimit: 0, arenaHalfDepth: 12*scale
    }) };
    ${rawResolver}
    return resolveRailOverheadReplayCamera;
  `)(THREE,scale,.05,10,72,scale,scale);
}
let projectionChecks=0;
function assertFrame(frame, anchor, points, aspect, scale, radius){
  assert.ok(frame);assert.equal(frame.fov,anchor.fov);
  const dir=frame.position.clone().sub(frame.target).normalize();
  const original=anchor.position.clone().sub(anchor.target).normalize();
  assert.ok(dir.distanceTo(original)<1e-10, 'preserve actual authored rail direction');
  assert.ok(frame.position.distanceTo(frame.target)>=anchor.position.distanceTo(anchor.target)-1e-10);
  const camera=new THREE.PerspectiveCamera(frame.fov,aspect,.001,10000);
  camera.position.copy(frame.position);camera.up.set(0,1,0);camera.lookAt(frame.target);camera.updateMatrixWorld(true);
  for(const point of points)for(const dx of [-radius,radius])for(const dy of [-radius,radius])for(const dz of [-radius,radius]){
    const projected=new THREE.Vector3((point.x+dx)*scale,frame.target.y+dy*scale,(point.y+dz)*scale).project(camera);
    assert.ok(Math.abs(projected.x)<.89 && Math.abs(projected.y)<.86,JSON.stringify(projected));projectionChecks++;
  }
}
test('actual authored rail opening lens/angle fits 5 viewports, two rail sides and three table scales',()=>{
  for(const scale of [.75,1,1.25])for(const side of ['back','front'])for(const [w,h] of [[360,800],[390,844],[430,932],[844,390],[932,430]]){
    const anchor=fixture(scale)({focusOverride:new THREE.Vector3(0,scale,.2*scale),minTargetY:scale,preferredRail:side});
    const points=[v(-2,-3),v(0,5),v(2,-2)];
    const pose=framePoolRoyaleRailFollow(points,{anchor,aspect:w/h,radius:.05,scale,cuePoint:v(-3,-5),targetPoint:v(2,-2)});
    assertFrame(pose,anchor,[...points,v(-3,-5),v(2,-2)],w/h,scale,.05);
    const moved=framePoolRoyaleRailFollow(points,{anchor,aspect:w/h,radius:.05,scale,cuePoint:v(-2,-1),targetPoint:v(4,6),contact:true});
    assertFrame(moved,anchor,[v(-2,-1),v(4,6)],w/h,scale,.05);
    assert.ok(moved.target.z>pose.target.z+scale,'target follows the moving actual object');
  }
});
test('seeded varied path and post-contact pair fits exact real perspective',()=>{
  let seed=41627;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const point=()=>v(rand()*10-5,rand()*18-9);
  for(let i=0;i<1000;i++){
    const scale=[.6,1,1.4][i%3],aspect=[.42,.53,.7,1.5,2.45][i%5],side=i%2?'front':'back';
    const r=.05,anchor=fixture(scale)({focusOverride:new THREE.Vector3(0,scale,.2*scale),minTargetY:scale,preferredRail:side});
    const points=[point(),point(),point()],cue=point(),target=point(),contact=i%2===0;
    const before=points.map(p=>p.clone());const c=cue.clone(),t=target.clone();
    const frame=framePoolRoyaleRailFollow(points,{anchor,aspect,radius:r,scale,cuePoint:cue,targetPoint:target,contact});
    assertFrame(frame,anchor,contact?[cue,target]:[...points,cue,target],aspect,scale,r);
    assert.ok(points.every((p,j)=>p.equals(before[j]))&&cue.equals(c)&&target.equals(t),'cannot mutate gameplay points');
  }
  console.log('projection corner assertions='+projectionChecks);
});
test('invalid or unconfirmed route leaves camera to existing fallback',()=>{
  const anchor=fixture(1)({focusOverride:new THREE.Vector3(0,1,.2),minTargetY:1,preferredRail:'back'});
  const opts={anchor,aspect:.45,radius:.05,scale:1,cuePoint:v(0,0),targetPoint:v(1,2)};
  const points=[v(1,2),v(3,4),v(2,3)];
  for(const options of [{...opts,targetPoint:null},{...opts,aspect:0},{...opts,scale:Infinity},{...opts,anchor:null},{...opts,anchor:{...anchor,position:anchor.target.clone()}},{...opts,anchor:{...anchor,position:anchor.target.clone().add(new THREE.Vector3(0,1,0))}}])
    assert.equal(framePoolRoyaleRailFollow(points,options),null);
  assert.equal(framePoolRoyaleRailFollow([v(0,0),v(1,2)],opts),null);
  assert.equal(framePoolRoyaleRailFollow([...points,v(NaN,0)],opts),null);
  assert.equal(selectPoolRoyaleImpactView({keepFullTable:true},null),'top');
  assert.equal(selectPoolRoyaleImpactView({targetId:'x'}, {playing:true}),null);
  const context=[v(-3,-6),v(-3,6),v(3,-6),v(3,6)];
  for(const aspect of [.45,2.16]) {
    const f=framePoolRoyaleRailFollow(points,{...opts,aspect,tableContext:context});
    const camera=new THREE.PerspectiveCamera(f.fov,aspect,.01,1000);
    camera.position.copy(f.position);camera.lookAt(f.target);camera.updateMatrixWorld(true);
    for(const p of context){const q=new THREE.Vector3(p.x,f.target.y,p.y).project(camera);
      assert.ok(Math.abs(q.y)<.93);if(aspect>=1)assert.ok(Math.abs(q.x)<.92);
    }
  }
});
test('actual runtime helper starts at impact, uses first actual target, preserves anchor and inactive target',()=>{
 const start=source.indexOf('        const resolveRailBankFollow ='),end=source.indexOf('        const updateCamera =',start);
 const create=new Function('framePoolRoyaleRailFollow','THREE',`
  let shooting=true, firstHit=null, worldScaleFactor=1;
  const WORLD_SCALE=1, BALL_R=.05, railOverheadSideRef={current:'back'}, camera={aspect:.44}, cue={active:true,pos:new THREE.Vector2(-2,-3)};
  const railFollowTableContext=[{x:-2.5,y:-5},{x:2.5,y:5}];
  const balls=[{id:'predicted',active:true,pos:new THREE.Vector2(2,-2)},{id:'actual',active:true,pos:new THREE.Vector2(4,6)}];
  ${source.slice(start,end)}
  return {resolveRailBankFollow,balls,cue,setHit(x){ firstHit=x; },setShooting(x){shooting=x;},setSide(x){railOverheadSideRef.current=x;},setScale(x){worldScaleFactor=x;}};
 `)(framePoolRoyaleRailFollow,THREE);
 const anchor=fixture(1)({focusOverride:new THREE.Vector3(0,1,.2),minTargetY:1,preferredRail:'back'});
 const other=fixture(1)({focusOverride:new THREE.Vector3(0,1,.2),minTargetY:1,preferredRail:'front'});
 let rebound={targetId:'predicted',points:[v(-2,-3),v(0,5),v(2,-2)]};
 assert.equal(create.resolveRailBankFollow(rebound,anchor),null);
 rebound.broadcastActive=true;rebound.keepFullTable=true;assert.equal(create.resolveRailBankFollow(rebound,anchor),null);
 rebound.keepFullTable=false;let a=create.resolveRailBankFollow(rebound,anchor);assert.ok(a);assert.equal(rebound.broadcastAnchor,anchor);
 create.setHit('actual');let b=create.resolveRailBankFollow(rebound,other);assert.notEqual(b.target.z,a.target.z);assert.equal(rebound.broadcastAnchor,anchor);
 assert.equal(rebound.followTargetId,'actual');assert.ok(rebound.followTargetPosition.equals(create.balls[1].pos));
 assertFrame(b,anchor,[create.cue.pos,create.balls[1].pos],.44,1,.05);
 create.balls[1].active=false;let c=create.resolveRailBankFollow(rebound,null);assert.deepEqual(c.target.toArray(),b.target.toArray());
 create.setSide('front');assert.equal(create.resolveRailBankFollow(rebound,null),null);
 assert.ok(create.resolveRailBankFollow(rebound,other));assert.equal(rebound.broadcastAnchor,other);
 create.setScale(.75);assert.equal(create.resolveRailBankFollow(rebound,null),null);
 assert.ok(create.resolveRailBankFollow(rebound,anchor));assert.equal(rebound.broadcastAnchor,anchor);
 create.setShooting(false);assert.equal(create.resolveRailBankFollow(rebound,anchor),null);
 assert.match(source,/const bankCamera = resolveRailBankFollow\(shotPrediction\?\.rebound, railCamera\)/);
 assert.match(source,/if \(impactView === 'rail' && !isPoolRoyalBreak\(frameRef\.current \?\? null\)\) \{\s+shotPrediction\.rebound\.broadcastActive = true;\s+\}\s+if \(impactView\) enterTopView/);
 assert.match(source,/const bankSnapshot = topViewRef\.current && overheadBroadcastVariantRef\.current === 'rail'/);
 assert.match(source,/const railSnapshot = bankSnapshot \?\? resolveRailOverheadReplayCamera/);
});

test('fitted rail context uses exact transformed positions and updates for scale',()=>{
 const root=new THREE.Group(), table=new THREE.Group(),fitted=new THREE.Group();fitted.userData.poolRoyaleExternalTableRoot=true;root.add(table);table.add(fitted);
 const tri=new THREE.BufferGeometry();tri.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,4,0,0,0,2,3],3));const mesh=new THREE.Mesh(tri);mesh.rotation.y=Math.PI/4;fitted.add(mesh);
 root.scale.setScalar(2);root.updateMatrixWorld(true);
 const bound=new THREE.Box3().setFromObject(fitted,true),conservative=new THREE.Box3().setFromObject(fitted);
 assert.ok(conservative.max.z-bound.max.z>0||conservative.max.x-bound.max.x>0);
 const ctx=measurePoolRoyaleRailContext(table,2);assert.equal(ctx.length,4);
 assert.ok(Math.abs(Math.max(...ctx.map(x=>x.x))*2-bound.max.x)<1e-10);
 assert.ok(Math.abs(Math.max(...ctx.map(x=>x.y))*2-bound.max.z)<1e-10);
 assert.ok(ctx.every(x=>x.worldY===bound.max.y));
 root.scale.setScalar(1);const changed=measurePoolRoyaleRailContext(table,1);
 assert.equal(changed[0].x,ctx[0].x);assert.equal(changed[0].y,ctx[0].y);assert.equal(changed[0].worldY,ctx[0].worldY*.5);
 assert.deepEqual(measurePoolRoyaleRailContext(new THREE.Group(),1),[]);
});
