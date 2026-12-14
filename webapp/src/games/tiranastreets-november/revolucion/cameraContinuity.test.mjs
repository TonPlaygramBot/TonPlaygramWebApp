import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { startCamera, positionCamera } from './sessionCamera.mjs';
import { createCameraBoom, minimumBoom } from './cameraBoom.mjs';

test('orbit pinch passes the head clearance limit without a sudden vertical jump',()=>{
  const view={...startCamera(),kind:'orbit',pitch:-.045};
  const state={player:{x:0,z:0},session:{camera:view},elapsed:10,duel:{walls:[]},trucks:[]};
  const focus=new Vector3(), head=new Vector3(0,1.605,0);
  for (const aspect of [360/800,390/844,430/932,16/9]) {
    const camera=new PerspectiveCamera(66,aspect), boom=createCameraBoom();
    let previous;
    for (let i=0;i<=1200;i++) {
      const depth=3.45-i*.001;
      view.zoom=5*Math.cos(view.pitch)/depth;
      positionCamera(view,camera,focus,state.player);
      boom.place(state,camera.position,focus,1/60,false,false);
      assert.ok(camera.position.distanceTo(head)>=minimumBoom-1e-8);
      if(previous) assert.ok(previous.distanceTo(camera.position)<.005);
      previous=camera.position.clone();
    }
  }
});
