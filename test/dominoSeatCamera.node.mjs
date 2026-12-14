import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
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
const mount=new Function('THREE','N','local','width','height',[
  block('const MODEL_SCALE =','function normalizeAvatarSource'),
  block('const TABLE_PLAYFIELD_SIDE_EXPANSION =',';')+';',
  block('const TABLE_OUTER_RADIUS =','(function buildTable()'),
  block('const SCALE = MODEL_SCALE *','function getTileSpanAlongChain'),
  'human=local; const createTablePlayers=true,controls={target:CAMERA_TARGET.clone()};let current=human;',
  'const camera=new THREE.PerspectiveCamera(CAMERA_FOV,width/height,CAMERA_NEAR,CAMERA_FAR);',
  'function getViewportMetrics(){return {isPortrait:width<height}}',
  block('const turnFocusTarget =',"controls.addEventListener('start'"),
  ...['seatBasisForAngle','seatBasisForIndex','visualSeat','getActiveCameraConstraints',
    'getActiveCameraTarget','computeDesiredCameraPosition','clampCameraPosition',
    'getSeatedCameraLockedPosition','applySeatedCameraLookAtTarget','updateTurnCameraFocus',
    'layoutSeat','computeHandSlotPosition'].map(helper),
  `return {visualSeat,camera,focus(i){
    current=i;
    for(let k=0;k<140;k++)updateTurnCameraFocus();
    camera.updateMatrixWorld();
  },rack(i){
    const p=computeHandSlotPosition(human,i,7);
    return p.add(new THREE.Vector3((i===0?-1:1)*DOMINO_WIDTH*HUMAN_PLAYER_HAND_TILE_SCALE/2,0,0));
  },head:new THREE.Vector3(0,1.35,-TABLE_OUTER_RADIUS-.30)}`
].join('\n'));

test('Domino places the correct touch rack on every local seat and a lone opponent across it',()=>{
  for(const n of [2,3,4])for(let local=0;local<n;local++){
    const {visualSeat,rack}=mount(T,n,local,390,844);
    assert.equal(visualSeat(local),0);
    assert.equal(new Set(Array.from({length:n},(_,i)=>visualSeat(i))).size,n);
    if(n===2)assert.equal(visualSeat(1-local),2);
    assert.ok(rack(0).x<0&&rack(6).x>0&&rack(0).z>0);
  }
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
