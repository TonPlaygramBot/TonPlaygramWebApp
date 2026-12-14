import test from 'node:test';
import assert from 'node:assert/strict';
import { arcadeCamera } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { cameraBlocked, sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { createCameraBoom, minimumBoom } from '../webapp/src/games/tiranastreets-november/revolucion/cameraBoom.mjs';
import { openParking, clearDistrictView, toLocal, walkCity } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { startCamera, positionCamera } from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';
import { Vector3, PerspectiveCamera } from '../webapp/node_modules/three/build/three.module.js';

const session=()=>({player:{x:0,z:0},elapsed:1,duel:{walls:[]},session:{camera:startCamera()},trucks:[]});
function sample(s,boom=createCameraBoom(),dt=1/60) {
  const {eye,back,center}=arcadeCamera(s);
  const target={...center};
  boom.place(s,back,center,dt,true,false);
  assert.deepEqual(target,center);
  assert.ok(Math.hypot(eye.x-back.x,eye.y-back.y,eye.z-back.z)>=minimumBoom-1e-6);
  assert.ok(!cameraBlocked(s,eye,back,.22));
  return back;
}

test('the invisible lane edges never collapse the camera or change simulation bounds',()=>{
  const s=session();
  for(const [x,z,yaw] of [[0,2.99,0],[8.68,-32,-Math.PI/2],[-8.68,-1,Math.PI/2],[0,-71.95,Math.PI]]) {
    Object.assign(s.player,{x,z});
    Object.assign(s.session.camera,{yaw,pitch:-.045});
    const {eye,back}=arcadeCamera(s);
    assert.equal(sweep(s,eye,back,.18,null).material,'wall');
    assert.deepEqual(sample(s),back);
  }
});

test('camera clears thin walls, an opaque van and vehicle roofs, then recovers smoothly',()=>{
  const s=session();
  s.session.camera.pitch=-.045;
  const boom=createCameraBoom();
  const start=sample(s,boom);
  s.duel.walls.push({minX:-2,maxX:2,minZ:.38,maxZ:.39,minY:0,maxY:5,material:'wall'});
  const tight=sample(s,boom);
  assert.ok(tight.z<.17 && tight.y>3.9);
  s.duel.walls.length=0;
  assert.deepEqual(sample(s,boom,0),tight);
  const easing=sample(s,boom);
  assert.ok(easing.z>tight.z && easing.z<start.z);
  for(let i=0;i<100;i++) sample(s,boom);
  assert.ok(Math.abs(sample(s,boom).z-start.z)<1e-5);
  s.session.field={press:{van:{x:0,z:1.45,halfWidth:1.5,halfDepth:1}}};
  assert.ok(sample(s).z<start.z);
  delete s.session.field;
  s.trucks=[{x:0,z:4.1,yaw:0,model:'black'}];
  assert.ok(sample(s).z<start.z);
  s.trucks[0].visible=false;
  assert.deepEqual(sample(s),start);
});

test('yaw, pitch and zoom sweeps stay outside the face with explicit first person untouched',()=>{
  const s=session(), boom=createCameraBoom();
  for(const zoom of [.65,1,2.25]) for(const pitch of [-.94,-.05,.36,.72]) {
    for(let i=0;i<20;i++) {
      Object.assign(s.session.camera,{yaw:i*Math.PI/10,pitch,zoom});
      sample(s,boom);
    }
  }
  for(const kind of ['first','overview','spectator']) {
    s.session.camera.kind=kind;
    const {eye,center}=arcadeCamera(s), desired={...eye};
    boom.place(s,eye,center,1/30,true,false);
    assert.deepEqual(eye,desired);
  }
});

test('open streets protect the boom from a mapped facade with the same heading on portrait screens',()=>{
  const s=session(), index=1;
  s.tour={walking:true,district:index};
  // Pick a real, walkable parking bay with a building in camera reach.
  let exercised=false;
  for(const parking of openParking()) {
    const p=toLocal(index,parking);
    if (Math.abs(walkCity(index,p,p,true).x-p.x)>.001) continue;
    for(let i=0;i<12;i++) {
      const yaw=Math.PI*i/6;
      const at=m=>({x:p.x-m*Math.sin(yaw),z:p.z+m*Math.cos(yaw)});
      if (clearDistrictView(index,p,at(5.6),.22) || !clearDistrictView(index,p,at(.8),.22)) continue;
      s.player=p;
      Object.assign(s.session.camera,{yaw,pitch:-.27});
      for(const aspect of [360/800,390/844,430/932]) {
        const camera=new PerspectiveCamera(66,aspect), focus=new Vector3();
        positionCamera(s.session.camera,camera,focus,p);
        const before=camera.position.clone();
        createCameraBoom().place(s,camera.position,focus,1/60,false,false);
        assert.ok(clearDistrictView(index,p,camera.position,.22));
        assert.ok(before.distanceTo(camera.position)>.1);
        const x=focus.x-camera.position.x,z=focus.z-camera.position.z;
        assert.ok(Math.abs(x*Math.cos(yaw)+z*Math.sin(yaw))<1e-8);
      }
      exercised=true;
      break;
    }
    if (exercised) break;
  }
  assert.ok(exercised);
});
