import { HumanModelLoader } from '../webapp/src/games/tiranastreets/HumanModelLoader.ts';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { PoolRoyalHumanPlayers } from '../webapp/src/pages/Games/shared/PoolRoyalHumanPlayers.ts';
import { readSnookerViewMetrics } from '../scripts/read-snooker-view-metrics.mjs';
import { loadPoseModel } from './fixtures/poolRoyalPoseTrace.mjs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';

import {resolveCueShotClearance} from '../webapp/src/pages/Games/shared/cueShotClearance.js';
import {resolveSnookerReachPlacement,createSnookerReachPresentation} from '../webapp/src/pages/Games/snookerReachPresentation.js';
import {normalizeSpinInput,MAX_CUE_TIP_OFFSET_RATIO,MAX_SPIN_OFFSET} from '../webapp/src/pages/Games/snookerRoyalSpinUtils.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
// Exact current source geometry regression, no external network, no browser or phone FPS claim.
test('Snooker reach equipment uses the original cue contact, actual table geometry and lifecycle',async()=>{
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
const path=(p)=>new URL('../webapp/'+p,import.meta.url);
const raw=fs.readFileSync(path('public/assets/snooker-royal/mesxwi/snooker-table.glb'));
const manager=new THREE.LoadingManager();
// Geometry-only QA: no real network fetch or texture decoding required.
manager.setURLModifier(url=>/\.(jpg|png)$/i.test(url)?'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=':url);
const gltf=await new GLTFLoader(manager).parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
const tableGeometry=JSON.parse(fs.readFileSync(path('src/pages/Games/snookerUploadedTableGeometry.json'),'utf8'));
const mappingSource=fs.readFileSync(path('src/pages/Games/snookerUploadedTable.ts'),'utf8');
const mapStart=mappingSource.indexOf('export function createUploadedSnookerMapping('),mapEnd=mappingSource.indexOf('export type UploadedSnookerMapping',mapStart);
const fitStart=mappingSource.indexOf('export function fitUploadedSnookerModel(');
assert.ok(mapStart>=0&&mapEnd>mapStart&&fitStart>mapEnd);
const mappingFn=mappingSource.slice(mapStart,mapEnd).replace('export function ','function ')
  .replace('(playWidth: number, playLength: number, ballRadius: number)','(playWidth,playLength,ballRadius)')
  .replace('([x, z]: number[])','([x,z])');
const fitFn=mappingSource.slice(fitStart).replace('export function ','function ')
  .replace('(model: THREE.Object3D, mapping: UploadedSnookerMapping, clothY: number, floorY: number)','(model,mapping,clothY,floorY)');
const {createUploadedSnookerMapping,fitUploadedSnookerModel}=new Function('THREE','geometry',mappingFn+'\n'+fitFn+'\nreturn {createUploadedSnookerMapping,fitUploadedSnookerModel};')(THREE,tableGeometry);
const PLAY_W=87.05149541177951,PLAY_H=174.73947532319522,BALL_R=1.233800722371678,u=PLAY_H/3.569,SCALE=BALL_R/.0525;
const cueLen=1.5*SCALE*1.35,frontLength=cueLen*.28,rearShaftLength=(cueLen-frontLength)*.55,tipShaftRadius=.008*SCALE,buttShaftRadius=.025*SCALE,joinRadius=THREE.MathUtils.lerp(tipShaftRadius,buttShaftRadius,.28);
const connectorHeight=.015*SCALE,tipLen=.015*SCALE*1.5,CUE_TIP_RADIUS=.009*SCALE,cueButtRadius=.03*SCALE;
const dimensions={cueBodyLength:cueLen,tipLead:connectorHeight+tipLen,tipRadius:CUE_TIP_RADIUS,tipShaftRadius,joinRadius,buttShaftRadius,buttCapRadius:cueButtRadius,frontLength,rearShaftLength};
const cueTipLocal=new THREE.Vector3(0,0,-cueLen/2-connectorHeight-tipLen),cueButtLocal=new THREE.Vector3(0,0,cueLen/2);
const mapping=createUploadedSnookerMapping(PLAY_W,PLAY_H,BALL_R);
const table=new THREE.Group();table.add(fitUploadedSnookerModel(gltf.scene,mapping,0,-42.5));
table.userData.mapping=mapping;table.userData.cushionTopLocal=mapping.cushionHeight;
const cueStick=new THREE.Group();table.add(cueStick);cueStick.visible=true;
const BALL_CENTER_Y=BALL_R,CUE_Y=BALL_CENTER_Y+.055*BALL_R;
const MAX_SPIN_CONTACT_OFFSET=BALL_R*MAX_CUE_TIP_OFFSET_RATIO/MAX_SPIN_OFFSET,MAX_SPIN_VISUAL_LIFT=MAX_SPIN_CONTACT_OFFSET;
const SNOOKER_CLEARANCE_MAX_PULL=BALL_R*(.42/.0525),clampedCueFollow=power=>BALL_R*(.08+power*.18);
const spinRangeRef={current:{offsetSide:MAX_SPIN_CONTACT_OFFSET,offsetVertical:MAX_SPIN_CONTACT_OFFSET}};
const cueAxisZ=new THREE.Vector3(0,0,1),TMP_VEC3_CUE_TIP_OFFSET=new THREE.Vector3(),TMP_VEC3_CUE_BUTT_OFFSET=new THREE.Vector3(),TMP_VEC3_BUTT=new THREE.Vector3();
const cue={id:'cue',active:true,pos:new THREE.Vector2()},balls=[cue];
const source=fs.readFileSync(path('src/pages/Games/SnookerRoyal.jsx'),'utf8');
const cs=source.indexOf('const computeSpinOffsets ='),ce=source.indexOf('      // The cue and balls',cs);
const bs=source.indexOf('const boundsForCue ='),be=source.indexOf('      const syncCueReach =',bs);
const ss=source.indexOf('const solveCue ='),se=source.indexOf('      const applyLegalSpin =',ss);
assert.ok(cs>=0&&ce>cs&&bs>ce&&be>bs&&ss>be&&se>ss);
const exactSource=source.slice(cs,ce)+source.slice(bs,be)+source.slice(ss,se);
const fixture=new Function('env','const {THREE,normalizeSpinInput,resolveCueShotClearance,cue,balls,table,spinRangeRef,BALL_CENTER_Y,CUE_Y,BALL_R,MAX_SPIN_CONTACT_OFFSET,MAX_SPIN_VISUAL_LIFT,SNOOKER_CLEARANCE_MAX_PULL,clampedCueFollow,cueTipLocal,cueButtLocal,cueButtRadius,CUE_TIP_RADIUS,cueStick,cueAxisZ,TMP_VEC3_CUE_TIP_OFFSET,TMP_VEC3_CUE_BUTT_OFFSET,TMP_VEC3_BUTT}=env;let cueClearanceBoxes,lastCueClearance;'+exactSource+'\nreturn {boundsForCue,solveCue,poseCue};')({
 THREE,normalizeSpinInput,resolveCueShotClearance,cue,balls,table,spinRangeRef,BALL_CENTER_Y,CUE_Y,BALL_R,MAX_SPIN_CONTACT_OFFSET,MAX_SPIN_VISUAL_LIFT,SNOOKER_CLEARANCE_MAX_PULL,clampedCueFollow,cueTipLocal,cueButtLocal,cueButtRadius,CUE_TIP_RADIUS,cueStick,cueAxisZ,TMP_VEC3_CUE_TIP_OFFSET,TMP_VEC3_CUE_BUTT_OFFSET,TMP_VEC3_BUTT});
const {boundsForCue,solveCue,poseCue}=fixture;
const boxes=boundsForCue();assert.equal(boxes.length,mapping.segments.length+4);
const W=2*Math.min(-mapping.field.minX,mapping.field.maxX),L=2*Math.min(-mapping.field.minY,mapping.field.maxY);
const ctl=createSnookerReachPresentation({table,cueStick,cueTipLocal,cueButtLocal,dimensions,unitScale:u});
const scenarios=[]; let shown=0,hidden=0,originalBlocked=0,extended=0,checks=0,frames=0,headIntersections=0,minGap=Infinity;const planTimes=[];
const check=(ok,msg)=>{checks++;assert.ok(ok,msg)};
function radius(distance){const t=Math.max(0,distance-dimensions.tipLead);if(distance<dimensions.tipLead)return Math.max(dimensions.tipRadius,dimensions.tipShaftRadius);if(t<dimensions.frontLength)return THREE.MathUtils.lerp(dimensions.tipShaftRadius,dimensions.joinRadius,t/dimensions.frontLength);if(t<dimensions.frontLength+dimensions.rearShaftLength)return THREE.MathUtils.lerp(dimensions.joinRadius,dimensions.buttShaftRadius,(t-dimensions.frontLength)/dimensions.rearShaftLength);return t<dimensions.cueBodyLength?dimensions.buttShaftRadius:dimensions.buttCapRadius}
for(const [x,z] of [[0,-75],[0,-35],[0,0],[0,25],[30,0],[-30,0]])for(const yaw of [0,Math.PI/6,Math.PI/2,Math.PI])for(const spin of [{x:0,y:0},{x:.75,y:0},{x:-.75,y:0},{x:0,y:.75},{x:0,y:-.75},{x:.66,y:.66},{x:-.66,y:-.66}])for(const power of [.2,.6,1]){
 cue.pos.set(x,z);const solution=solveCue(new THREE.Vector2(Math.sin(yaw),Math.cos(yaw)),spin,power);
 if(solution.blocked){originalBlocked++;continue}
 const cueBall=new THREE.Vector3(x,BALL_CENTER_Y,z),props={solution,cueBall,tableW:W,tableL:L,clothY:0,unitsPerMetre:u,dimensions,boxes,balls:[{x,y:BALL_CENTER_Y,z,radius:BALL_R}]};
 const startPlan=performance.now(),plan=resolveSnookerReachPlacement(props);planTimes.push(performance.now()-startPlan);
 if(!plan){hidden++;continue}
 shown++;if(plan.extension>0)extended++;
 const before=JSON.stringify(solution);let prevHead,prevFeet;
 const originalQuaternion=new THREE.Quaternion().setFromUnitVectors(cueAxisZ,solution.axis.clone().negate());
 for(const pull of [Math.max(solution.idle,solution.pull),0,-solution.follow]){
  poseCue(solution,pull);const cuePosition=cueStick.position.clone();
  const p=ctl.pose(props);table.updateMatrixWorld(true);check(p!=null,'actual live contact geometry accepts pose');
  check(cueStick.position.equals(cuePosition)&&cueStick.quaternion.angleTo(originalQuaternion)<1e-7,'physical cue unmodified');
  const group=table.getObjectByName('CueReachEquipment'),head=group.getObjectByName('BlenderCueReach_head'),feet=group.children[1].children.filter(v=>v.name==='BlenderCueReach_foot');
  if(prevHead)check(prevHead.distanceTo(head.position)<1e-8,'stationary rest');
  prevHead=head.position.clone();for(const foot of feet){check(Math.abs(new THREE.Box3().setFromObject(foot).min.y)<1e-7,'feet on cloth')}
  const movingTip=cueTipLocal.clone().applyQuaternion(cueStick.quaternion).add(cueStick.position);
  const length=solution.tip.distanceTo(solution.back),attr=head.geometry.attributes.position,idx=head.geometry.index;
  for(let i=0;i<idx.count;i+=3){
    const v=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(attr,idx.getX(i+j)).applyMatrix4(head.matrixWorld));
    v.push(v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1/3),v[0].clone().lerp(v[1],.5),v[1].clone().lerp(v[2],.5),v[2].clone().lerp(v[0],.5));
    for(const p of v){const along=-p.clone().sub(movingTip).dot(solution.axis);if(along>0&&along<length){const gap=p.distanceTo(movingTip.clone().addScaledVector(solution.axis,-along))-radius(along);minGap=Math.min(minGap,gap);if(gap<-1e-5)headIntersections++}}
  }
  check(JSON.stringify(solution)===before,'solution unchanged');
  frames++;
 }
 ctl.hide();
}
check(headIntersections===0,'no sampled actual triangle/cue shaft intersection');
// Explicit prove a far, unobstructed centre shot and reject a genuine object
// ball occupying the exact chosen brass head/shaft path. Both results leave
// the underlying solveCue object unchanged.
cue.pos.set(0,0);const sol=solveCue(new THREE.Vector2(0,1),{x:0,y:0},.6);
const props={solution:sol,cueBall:new THREE.Vector3(0,BALL_CENTER_Y,0),tableW:W,tableL:L,clothY:0,unitsPerMetre:u,dimensions,boxes,balls:[{x:0,y:BALL_CENTER_Y,z:0,radius:BALL_R}]};
const plan=resolveSnookerReachPlacement(props);check(plan?.extension>0,'far centre uses real rest and extension');
const crowded=[...props.balls];for(const z of [.32,.36,.40])crowded.push({x:0,y:BALL_CENTER_Y,z:-z*u,radius:BALL_R});
check(resolveSnookerReachPlacement({...props,balls:crowded})===null,'occupied cross head denied visually');
check(resolveSnookerReachPlacement({...props,boxes:[]})===null,'unready collision boxes denied');
poseCue(sol,0);const pose=ctl.pose(props);check(pose!=null,'visible centre reach');
// Mount the same rig at the actual long shot. Switching actors on must
// invalidate a cached opposite-side plan without moving the real cue.
check(source.includes('preferLeftGrip: humanPlayers.enabled.current'), 'live table requests the bridge side');
const supported = ctl.pose({ ...props, preferLeftGrip: true });
check(supported.restGrip.x > 0 && pose.restGrip.x < 0, 're-plan for the left hand');
check(supported.extensionRear.equals(pose.extensionRear), 'unchanged extension');
const pole = table.getObjectByName('BlenderCueReach_handle');
check(supported.restRadius === pole.scale.x && supported.restRadius > 0, 'left hand receives the actual pole radius');
check(resolveSnookerReachPlacement({ ...props, preferLeftGrip: true, balls: crowded }) === null,
  'the preferred side still rejects an occupied head');
const loader = new HumanModelLoader();
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(null) }));
const avatar = fs.readFileSync(path('public' + TURI_MODEL_URL));
const turi = await loader.parseAsync(avatar.buffer.slice(avatar.byteOffset, avatar.byteOffset + avatar.byteLength), '');
loader.dispose();
const metrics = await readSnookerViewMetrics();
const floorY = metrics.floorY - metrics.clothY;
const players = new PoolRoyalHumanPlayers(table, {
  tableW: metrics.tableW, tableL: metrics.tableL, floorY, clothY: 0,
  model: await loadPoseModel(), liveEquipment: 'snooker', targetHeight: -floorY * 1.88,
  localPlayer: { seat: 'A', model: turi.scene, modelUrl: TURI_MODEL_URL }
});
try {
  check(await players.ready, 'loaded both skinned players');
  const rig = players.players[0].human;
  const point = bone => bone.getWorldPosition(new THREE.Vector3());
  let fixedHand, movingGrip;
  for (const pull of [0, sol.pull / 2, sol.pull, 0, -sol.follow]) {
    poseCue(sol, pull);
    const support = ctl.pose({ ...props, preferLeftGrip: true, followingThrough: pull < 0 });
    const cueEnd = local => local.clone().applyQuaternion(cueStick.quaternion).add(cueStick.position);
    players.update(1 / 60, {
      state: pull < 0 ? 'striking' : 'dragging', power: .6, nowMs: 1, activeSeat: 'A', support,
      cueBall: props.cueBall, cueTip: cueEnd(cueTipLocal), cueBack: cueEnd(cueButtLocal),
      aimForward: plan.forward, cueRadius: CUE_TIP_RADIUS,
      bridgeBounds: { halfWidth: W / 2, halfLength: L / 2 },
      bridgeObstacles: [{ position: props.cueBall, radius: BALL_R }]
    });
    table.updateMatrixWorld(true);
    const middle = side => point(rig[side + 'Fingers'].find(b => b.name.endsWith('Middle1')));
    const left = middle('left'), right = middle('right');
    const offset = right.clone().sub(support.extensionRear);
    fixedHand ??= left;
    movingGrip ??= offset;
    check(left.distanceTo(fixedHand) < .001 * u, 'rest stays planted');
    check(left.clone().sub(support.restGrip).length() < .035 * u, 'left knuckle at actual pole');
    check(offset.distanceTo(movingGrip) < .001 * u, 'rear hand tracks the sliding extension');
    check(offset.dot(plan.axis) > 0 && offset.dot(plan.axis) < plan.extension, 'hand on the extension');
    check(offset.clone().cross(plan.axis).length() < .035 * u, 'right knuckle near handle');
    for (const side of ['left', 'right']) {
      const wrist = point(rig.bones[side + 'Hand']);
      const elbow = point(rig.bones[side + 'LowerArm']);
      check(wrist.clone().sub(elbow).angleTo(middle(side).sub(wrist)) < Math.PI / 3, 'no folded wrists');
      const joint = rig.bones[side + 'Hand'];
      check(joint.quaternion.angleTo(rig.restQuats.get(joint)) < Math.PI * .4, 'no axial flip on the rest or extension');
    }
  }
} finally {
  players.dispose();
}
poseCue(sol, 0);
const eye=pose.extensionRear.clone().lerp(cueStick.position,.2);
const guarded=ctl.pose({...props,eye});check(guarded?.extensionRear==null,'camera obstruction guard');
// Exact-value memo: new identity every rendered frame, same full-precision
// geometry/layout. Watch actual rail-box accesses rather than mock timings.
let getCount=0;
const watched=new Proxy(boxes,{get(t,p,r){getCount++;return Reflect.get(t,p,r)}});
ctl.hide();poseCue(sol,0);cueStick.visible=true;
const first=ctl.pose({...props,boxes:watched});check(!!first?.extensionRear,'memo first plan');
const accesses=getCount;
const t0=performance.now();
for(let i=0;i<1000;i++){
 const same={...sol,tip:sol.tip.clone(),back:sol.back.clone()};
 const p=ctl.pose({...props,solution:same,boxes:watched,balls:props.balls.map(b=>({...b}))});
 check(!!p?.extensionRear,'equivalent solution still shown');
}
const memoMilliseconds=performance.now()-t0;
check(getCount===accesses,'no rail-box scan for 1000 new equivalent solution objects');
const changed={...sol,tip:sol.tip.clone().addScaledVector(sol.axis,1e-7),back:sol.back.clone().addScaledVector(sol.axis,1e-7)};
ctl.pose({...props,solution:changed,boxes:watched});
check(getCount>accesses,'exact tiny geometry change does refresh');
ctl.hide();poseCue(sol,Math.max(sol.idle,sol.pull));cueStick.visible=true;
const pre=ctl.pose(props);check(!!pre?.extensionRear&&!!pre.restGrip,'both props before impact');
const reachGroup=table.getObjectByName('CueReachEquipment'),restHead=reachGroup.getObjectByName('BlenderCueReach_head');
const oldHead=restHead.position.clone(),oldRestGrip=pre.restGrip.clone();
poseCue(sol,-sol.follow);
const movedAhead={x:0,y:BALL_CENTER_Y,z:15,radius:BALL_R};
const after=ctl.pose({...props,followingThrough:true,balls:[movedAhead]});
check(!!after?.extensionRear&&!!after.restGrip,'clear original follow-through retains both props');
check(oldHead.equals(restHead.position)&&oldRestGrip.equals(after.restGrip),'head and rest grip never slide');
check(after.extensionRear.distanceTo(pre.extensionRear)>1e-5,'extension rides original cue follow-through');
const nearbyRest={x:plan.support.x,y:BALL_CENTER_Y,z:plan.support.z,radius:BALL_R};
const restRisk=ctl.pose({...props,followingThrough:true,balls:[nearbyRest]});
check(restRisk?.restGrip==null&&!!restRisk?.extensionRear,'rest risk removes rest only, not extension');
const stillRemoved=ctl.pose({...props,followingThrough:true,balls:[movedAhead]});
check(stillRemoved?.restGrip==null&&!!stillRemoved?.extensionRear,'removed rest stays removed through shot');
ctl.hide();poseCue(sol,0);cueStick.visible=true;ctl.pose(props);poseCue(sol,-sol.follow);
const nearbyExtension={x:after.extensionRear.x,y:after.extensionRear.y,z:after.extensionRear.z,radius:BALL_R};
const extRisk=ctl.pose({...props,followingThrough:true,balls:[nearbyExtension]});
check(extRisk?.extensionRear==null&&!!extRisk?.restGrip,'extension risk removes extension only');
const sideEye=new THREE.Vector3(-30,35,-38),sideTarget=new THREE.Vector3(-30,35,-10);
const viewSafe=ctl.pose({...props,eye:sideEye,aimTarget:sideTarget});check(!!viewSafe,'safe lateral view');
const occEye=plan.headCenter.clone().add(new THREE.Vector3(-10,0,0));
const occTarget=plan.headCenter.clone().add(new THREE.Vector3(10,0,0));
const aimGuard=ctl.pose({...props,eye:occEye,aimTarget:occTarget});
check(aimGuard?.restGrip==null,'meaningful aim target obstruction hides rest');
ctl.hide();cueStick.visible=true;
check(ctl.pose({...props,followingThrough:true})===null,'no late accessory invented during follow-through without pre-impact plan');

cueStick.visible=false;check(ctl.pose(props)===null,'hidden cue hides visual');
ctl.dispose();check(!table.getObjectByName('CueReachEquipment'),'unmounted and disposed');
console.log(JSON.stringify({actualSource:true,actualRailBoxes:boxes.length,scenarios:shown+hidden+originalBlocked,shown,extended,hidden,originalBlocked,frames,checks,headIntersections,minHeadGapMm:minGap/u*1000,reachExample:{extensionM:plan.extension/u,restM:plan.handle.distanceTo(plan.socket)/u},mapping:{W,L,cushion:mapping.cushionHeight},memo1000Ms:memoMilliseconds,memoRailAccesses:accesses,uniquePlanMs:{count:planTimes.length,p50:planTimes.toSorted((a,b)=>a-b)[Math.floor(.50*planTimes.length)],p95:planTimes.toSorted((a,b)=>a-b)[Math.floor(.95*planTimes.length)],max:Math.max(...planTimes),total:planTimes.reduce((a,b)=>a+b,0)}},null,2));

});
