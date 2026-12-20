import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import { createTurnSeatFocus } from '../webapp/src/pages/Games/shared/turnSeatFocus.js';
import * as T from '../webapp/node_modules/three/build/three.module.js';

// Exercise the real public runtime without loading a room or a WebGL context.
// Keep the table, tile, perspective and camera constants in one place.
const source=readFileSync(new URL('../webapp/public/domino-royal-game.js',import.meta.url),'utf8');
function block(from,to){
  const i=source.indexOf(from),j=source.indexOf(to,i);
  assert.ok(i>=0&&j>i,from);
  return source.slice(i,j);
}
function helper(name){return block('function '+name+'(', '\n}')+'\n}';}
const createCamera=new Function('createTurnSeatFocus','THREE','N','local','width','height',[
  block('const MODEL_SCALE =','function normalizeAvatarSource'),
  block('const TABLE_PLAYFIELD_SIDE_EXPANSION =',';')+';',
  block('const LANDSCAPE_BADGE_INSET =',';')+';',
  block('const TABLE_OUTER_RADIUS =','(function buildTable()'),
  block('const SCALE = MODEL_SCALE *','function getTileSpanAlongChain'),
  'human=local; const createTablePlayers=true,controls={target:CAMERA_TARGET.clone()},drawAnimations=[],placementAnimations=[];let current=human;',
  'const camera=new THREE.PerspectiveCamera(CAMERA_FOV,width/height,CAMERA_NEAR,CAMERA_FAR);',
  'function getViewportMetrics(){return {isPortrait:width<height}}',
  `const players=[], rail={height:56}, status={bottom:51}, canvas={width:width*.97,height:height*.97,top:height*.015};
  const renderer={domElement:{getBoundingClientRect:()=>canvas}};
  const document={getElementById:id=>({getBoundingClientRect:()=>id==='railControls'?rail:status})};
  function fitCamera(){camera.aspect=canvas.width/canvas.height;camera.updateProjectionMatrix();}
  controls.update=()=>camera.lookAt(controls.target);`,
  block('const turnFocusTarget =',"controls.addEventListener('start'"),
  ...['seatBasisForAngle','seatBasisForIndex','visualSeat','getActiveCameraConstraints',
    'getActiveCameraTarget','computeDesiredCameraPosition','clampCameraPosition',
    'getSeatedCameraLockedPosition','applySeatedCameraLookAtTarget','getTurnSeatTarget','updateTurnCameraFocus','queueDominoCameraFocus',
    'fitTopDownCamera','getTopDownFramingOffset','computeTopDownCameraPosition','topDownRackScale',
    'positionCameraForViewport','applyCameraConstraints','getDesiredCameraPosition','applyCameraZoomScale',
    'layoutSeat','computeHandSlotPosition','fitLocalDominoRack','layoutLocalDominoRack',
    'findPickRoot','pickDominoTarget'].map(helper),
  `let now=0;return {visualSeat,camera,drawAnimations,pick:pickDominoTarget,
  view(mode,railTop){
    cameraViewMode=mode;
    rail.top=railTop;
    positionCameraForViewport({force:true});
    camera.updateMatrixWorld();
  },
  flatRack(hand){
    const scale=topDownRackScale(hand.length);
    hand.forEach(({mesh},i)=>{
      mesh.position.copy(computeHandSlotPosition(human,i,hand.length));
      mesh.scale.set(DOMINO_WIDTH,DOMINO_LENGTH/2,DOMINO_WIDTH).multiplyScalar(scale);
      mesh.rotation.x=-Math.PI/2;
      mesh.updateMatrixWorld();
    });
  },
  rimTop:RIM_TOP, markerEdge:XMAX+DOMINO_LENGTH/2, surface:CHAIN_TILE_Y,
  zoom:applyCameraZoomScale,
  fit(hand,railTop){
    players[human]={hand};
    rail.top=railTop;
    layoutLocalDominoRack();
  },aim(i){return getTurnSeatTarget(i,new THREE.Vector3())},
  play(end){
    const segment={mesh:new THREE.Object3D()};
    segment.mesh.position.copy(getTurnSeatTarget(current,new THREE.Vector3()));
    placementAnimations.push({segment,end,startTime:now,duration:1000,move:{release:.48}});
    queueDominoCameraFocus(segment);
  },
  hold(i,ms){turnFocus.hold(i,now+ms)},
  step(i,ms){
    current=i;
    updateTurnCameraFocus(now+=ms);
    camera.updateMatrixWorld();
  },focus(i){
    current=i;
    for(let k=0;k<35;k++)updateTurnCameraFocus(now+=16);
    camera.updateMatrixWorld();
  },rack(i){
    const p=computeHandSlotPosition(human,i,7);
    return p.add(new THREE.Vector3((i===0?-1:1)*DOMINO_WIDTH*HUMAN_PLAYER_HAND_TILE_SCALE/2,0,0));
  },head:new THREE.Vector3(0,1.35,-TABLE_OUTER_RADIUS-.30)}`
].join('\n'));

const mount = (...args) => createCamera(createTurnSeatFocus, ...args);

test('Domino follows the landing point after the fingers let go and yields to the next player', () => {
  const {camera,focus,aim,play,step}=mount(T,4,0,390,844);
  focus(1);
  const original=camera.quaternion.clone();
  const end=new T.Vector3(-.4,.8,.3);
  play(end);
  step(1,470);
  assert.ok(camera.quaternion.angleTo(original)<1e-6);
  step(1,10);
  step(1,450);
  assert.ok(Math.abs(end.project(camera).x)<.01);
  focus(3);
  assert.ok(Math.abs(aim(3).project(camera).x)<.01);
});

test('seated camera tracks each actor through the tile release and leaves overhead untouched', () => {
  for (const [w,h] of [[390,844],[844,390]]) for (const n of [2,3,4]) for (let local=0;local<n;local++) {
    const {camera,focus,step,hold,aim,view}=mount(T,n,local,w,h);
    focus(local);
    const eye=camera.position.clone(), start=camera.quaternion.clone();
    for (let actor=0;actor<n;actor++) {
      if (actor===local) continue;
      focus(actor);
      const {x,y,z}=aim(actor).project(camera);
      assert.ok(Math.abs(x)<.01 && Math.abs(y)<.01 && Math.abs(z)<1,[w,h,n,local,actor,x,y,z]);
      assert.ok(camera.position.distanceTo(eye)<1e-6);
      const settled=camera.quaternion.clone();
      step(actor,90000);
      hold(actor,480);
      step(local,420);
      assert.ok(camera.quaternion.angleTo(settled)<1e-6);
      step(local,60);
      step(local,220);
      assert.ok(camera.quaternion.angleTo(start)>1e-3 && camera.quaternion.angleTo(settled)>1e-3);
      step(local,220);
      assert.ok(camera.quaternion.angleTo(start)<1e-6);
    }
    view('2d',h-100);
    const overhead=camera.matrixWorld.clone();
    focus((local+1)%n);
    assert.ok(camera.matrixWorld.equals(overhead));
  }
});

test('Domino places the correct touch rack on every local seat and a lone opponent across it',()=>{
  for(const n of [2,3,4])for(let local=0;local<n;local++){
    const {visualSeat,rack}=mount(T,n,local,390,844);
    assert.equal(visualSeat(local),0);
    assert.equal(new Set(Array.from({length:n},(_,i)=>visualSeat(i))).size,n);
    if(n===2)assert.equal(visualSeat(1-local),2);
    assert.ok(rack(0).x<0&&rack(6).x>0&&rack(0).z>0);
  }
});

function makeHand(count, owner) {
  const body = new T.BoxGeometry(1, 2, .22);
  return Array.from({length:count}, () => {
    const mesh = new T.Mesh(body);
    mesh.scale.z = .016 / .22 / .1;
    mesh.userData.owner = owner;
    return {mesh};
  });
}

test('overhead fits both end markers, keeps the flat hand above the rim and restores seated framing', () => {
  for (const [w,h,rail] of [[320,568,373],[390,844,649],[390,844,615],[430,932,737],[844,390,330],[667,320,240]]) {
    const local=1;
    const {view,camera,flatRack,pick,rimTop,markerEdge,surface,zoom}=mount(T,2,local,w,h);
    const original = camera.projectionMatrix.clone();
    view('2d',rail);
    const fits = point => {
      const {x,y}=point.project(camera);
      const screenY = h * (.5 - .485*y);
      assert.ok(Math.abs(x)<1 && screenY>51 && screenY<rail, [w,h,x,screenY].join(','));
    };
    for (const x of [-markerEdge,markerEdge]) for (const z of [-markerEdge,markerEdge]) {
      fits(new T.Vector3(x,surface,z));
    }
    for (const count of [1,7,12,21]) {
      const hand=makeHand(count,local);
      flatRack(hand);
      const meshes=hand.map(t=>t.mesh);
      let previous=-Infinity;
      for (const mesh of meshes) {
        const box=new T.Box3().setFromObject(mesh);
        assert.ok(box.min.y>rimTop && box.min.x>previous);
        previous=box.max.x;
        fits(box.min);
        fits(box.max);
        const pointer=mesh.position.clone().project(camera);
        assert.equal(pick(new T.Raycaster(),camera,pointer,meshes,{},local),mesh);
      }
    }
    const fitted=camera.position.clone();
    zoom(.75);
    assert.ok(camera.position.y<fitted.y);
    zoom(1/.75);
    assert.ok(camera.position.distanceTo(fitted)<1e-6);
    view('3d',rail);
    camera.projectionMatrix.elements.forEach((v,i)=>assert.ok(Math.abs(v-original.elements[i])<1e-10));
  }
});

test('a forced draw keeps both rows above the buttons and each physical tile tappable', () => {
  for (const [w,h,rail] of [
    [320,568,373],[360,800,605],[390,844,649],[390,844,615],[430,932,737],[844,390,330]
  ]) {
    for (const local of [0,1]) {
      const {camera,focus,pick,fit} = mount(T,2,local,w,h);
      focus(local);
      for (const count of [1,7,8,9,10,12,15,21]) {
        const hand = makeHand(count,local);
        fit(hand,rail);
        const meshes = hand.map(t=>t.mesh);
        const rows = new Set(meshes.map(m=>m.position.y));
        if (count === 7 || w > h) assert.equal(rows.size,1);
        if (count === 12 && w === 390) assert.equal(rows.size,2);
        for (const mesh of meshes) {
          const point = mesh.position.clone().project(camera);
          const hit = pick(new T.Raycaster(),camera,point,meshes,{},local);
          assert.equal(hit?.uuid,mesh.uuid);
          for (const x of [-.5,.5]) for (const y of [-1,1]) {
            const face = mesh.localToWorld(new T.Vector3(x,y,.11)).project(camera);
            const screenY = h * (.5 - .485 * face.y);
            if (w>h) assert.ok((face.x + 1) * w * .485 > 110, 'clear of the selfie and seat name');
            assert.ok(Math.abs(face.x)<.98 && screenY < rail && screenY > h*.53,
              [w,h,count,face.x,screenY].join(','));
          }
        }
      }
    }
  }
});

test('rotation retargets the pending draw without moving the airborne tile or replacing the hand', () => {
  const phone = mount(T,2,0,390,844);
  const wide = mount(T,2,0,844,390);
  const hand = makeHand(13,0);
  const tile = hand.at(-1);
  const draw = {tile,end:new T.Vector3(),endScale:tile.mesh.scale.clone()};
  phone.drawAnimations.push(draw);
  wide.drawAnimations.push(draw);
  phone.fit(hand,649);
  assert.ok(draw.end.y < hand[0].mesh.position.y);
  wide.fit(hand,330);
  assert.equal(draw.end.y,hand[0].mesh.position.y);
  assert.equal(draw.end.x,-hand[0].mesh.position.x);
  assert.deepEqual(draw.endScale,hand[0].mesh.scale);
  assert.equal(tile.mesh.position.length(),0);
  assert.equal(tile.mesh.scale.x,1);
});

test('the seated view contains both ends of the local hand and the opposite face',()=>{
  for(const [w,h] of [[360,800],[390,844],[430,932],[844,390]]){
    for(const n of [2,4])for(let i=0;i<n;i++){
      const {camera,rack,focus,head}=mount(T,n,i,w,h);
      focus(i);
      assert.ok(rack(3).project(camera).y<-.22);
      for(const point of [rack(0),rack(6),head]){
        const {x,y,z}=point.project(camera);
        assert.ok(Math.abs(x)<.98&&Math.abs(y)<.91&&Math.abs(z)<1,[w,h,x,y,z].join(','));
      }
    }
  }
});
