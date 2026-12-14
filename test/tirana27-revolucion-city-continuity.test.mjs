import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../webapp/node_modules/three/build/three.module.js';
import { createCityFraming, createCityGait } from '../webapp/src/games/tiranastreets-november/revolucion/cityContinuity.mjs';
import { districts, toWorld, toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { startCamera, positionCamera } from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';
import { createCameraBoom, minimumBoom } from '../webapp/src/games/tiranastreets-november/revolucion/cameraBoom.mjs';
import { stepWalk, walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';

const sample=()=>({elapsed:0,session:{camera:startCamera(),playerYaw:0},tour:{district:1,walking:false},
  player:{x:0,z:0,vx:0,vz:-4.2},trucks:[],duel:{walls:[]}});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' differs from '+b);

test('an automatic crossing into a rotated district preserves the actual captured camera and world orientation',()=>{
  const s=begin(0,false,{...preset('sandbox'), count:30, district:0});
  const view=s.session.camera, gait=createCityGait();
  Object.assign(view,{yaw:1.1,pitch:-.32,zoom:1.6});
  assert.ok(walkOut(s));
  const angle=districts[3].yaw-districts[0].yaw;
  const vx=Math.cos(angle)*4.2, vz=-Math.sin(angle)*4.2;
  const local=toLocal(0,toWorld(3,{x:-8.115,z:-5}));
  Object.assign(s.player,{x:local.x,z:local.z,vx,vz});
  s.session.playerYaw=Math.atan2(-vx,-vz);
  const inputYaw=Math.atan2(vx,-vz)-view.yaw;
  const worldHeading=s.session.playerYaw+districts[0].yaw;
  const eye=view.yaw-districts[0].yaw;
  gait.sample(s,false);
  s.elapsed+=1/60;
  stepWalk(s,{x:Math.sin(inputYaw),y:Math.cos(inputYaw)},1/60,begin);
  assert.equal(s.tour.district,3);
  assert.equal(s.session.camera,view);
  near(view.zoom,1.6);
  near(view.pitch,-.32);
  near(Math.cos(view.yaw-districts[3].yaw-eye),1);
  const pose=gait.sample(s,false);
  near(Math.cos(s.session.playerYaw+districts[3].yaw-worldHeading),1);
  near(pose.rebase,-angle);
  near(pose.lean,0);
  near(pose.stride,4.2/7.6);
  near(gait.sample(s,false).rebase,0);
});

test('street gait follows actual steps, settles against a kerb and holds through repeated paused draws',()=>{
  const s=sample(), gait=createCityGait();
  s.player.vz=-7.6;
  near(gait.sample(s,false).stride,1);
  let pose;
  for (let i=0;i<25;i++) {
    s.elapsed+=1/60;
    pose=gait.sample(s,false);
  }
  assert.ok(pose.stride<.001);
  for (let i=0;i<15;i++) {
    s.elapsed+=1/60;
    s.player.z-=7.6/60;
    s.session.playerYaw-=.09;
    pose=gait.sample(s,false);
  }
  assert.ok(pose.lean>.84 && pose.stride>.99);
  const stopped={...pose};
  for (let i=0;i<30;i++) assert.deepEqual(gait.sample(s,false),stopped);
  near(gait.sample(s,true).lean,0);
  s.tour.ride={active:0};
  near(gait.sample(s,false).stride,0);
  s.tour.ride.active=-1;
  s.player.vz=0;
  near(gait.sample(s,false).stride,0);
  s.player.x+=16;
  s.elapsed+=1/60;
  near(gait.sample(s,false).stride,0);
});

function rig(width=390,height=844) {
  const s=sample(), camera=new PerspectiveCamera(65,width/height), focus=new Vector3();
  const view=s.session.camera, framing=createCityFraming(), boom=createCameraBoom();
  function draw(dt,calm=false) {
    s.elapsed+=dt;
    if (s.tour.walking) positionCamera(view,camera,focus,s.player);
    else {
      camera.position.set(s.player.x+1,2.6,s.player.z+3.05);
      focus.set(s.player.x,1.2,s.player.z-24);
      camera.fov=65;
    }
    const target=focus.clone();
    framing.apply(s,camera,focus,!s.tour.walking,calm);
    if (!s.tour.walking) assert.deepEqual(focus,target);
    boom.place(s,camera.position,focus,dt,!s.tour.walking,calm);
    const distance=camera.position.distanceTo(new Vector3(s.player.x,1.605,s.player.z));
    if (view.kind==='first') near(distance,0);
    else assert.ok(distance>=minimumBoom-1e-7);
    return camera.position.clone();
  }
  return {s,camera,focus,view,framing,draw};
}

for (const [width,height] of [[360,800],[390,844],[430,932]]) test('street camera handoff respects drag, elapsed time, clearance and reduced motion at '+width+' × '+height,()=>{
  const {s,view,draw,camera,focus}=rig(width,height);
  const initial=draw(0);
  const direction=focus.clone().sub(initial).normalize();
  s.tour.walking=true;
  near(draw(1/60).distanceTo(initial),0);
  near(direction.distanceTo(focus.clone().sub(camera.position).normalize()),0);
  const first=draw(.08);
  assert.ok(first.z>initial.z);
  assert.deepEqual(draw(0),first);
  view.yaw=Math.PI/2;
  s.player.x+=.6;
  const moved=draw(0);
  near(moved.x,.6-first.z);
  near(moved.z,first.x);
  const end=draw(.24);
  const expected=new PerspectiveCamera(65,width/height);
  positionCamera(view,expected,new Vector3(),s.player);
  near(end.distanceTo(expected.position),0);
  s.tour.walking=false;
  view.yaw=0;
  s.duel.walls.push({minX:-2,maxX:2,minZ:.5,maxZ:.51,minY:0,maxY:8});
  assert.ok(draw(1/60).z<.29);
  s.duel.walls.length=0;
  s.tour.walking=true;
  positionCamera(view,expected,new Vector3(),s.player);
  near(draw(1/60,true).distanceTo(expected.position),0);
});

test('switching camera, changing tour or backing out resets the transition without reusing an old image',()=>{
  const {s,view,draw,camera,focus,framing}=rig();
  draw(0);
  s.tour.walking=true;
  draw(.03);
  view.kind='first';
  draw(.01);
  near(camera.position.y,1.605);
  near(camera.position.z,s.player.z);
  view.kind='follow';
  const unblended=draw(.02);
  s.tour.walking=false;
  draw(.02);
  s.tour={...s.tour,walking:true};
  near(draw(.02).distanceTo(unblended),0);
  s.tour.walking=false;
  draw(.02);
  framing.reset();
  s.tour.walking=true;
  near(draw(.02).distanceTo(unblended),0);
  assert.ok(Number.isFinite(focus.y));
});
