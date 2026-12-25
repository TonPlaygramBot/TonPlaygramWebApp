import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  createGroundedBoardSupport, createRoundedBoardFrameGeometry, createMoldedTokenGeometry
} from '../webapp/src/games/fourinrow/boardVisuals.mjs';
import {createArenaTable} from '../webapp/src/games/shared/arenaLoungeFurniture.mjs';

const src = readFileSync(new URL('../webapp/src/pages/Games/FourInRowRoyal.jsx',import.meta.url),'utf8');
const K = new Function('THREE', src.slice(src.indexOf('const MODEL_SCALE'),src.indexOf('const DRACO_DECODER_PATH')) +
  'return {BOARD_AND_CHIPS_SCALE,BOARD_VISUAL_SIZE_BOOST,BOARD_TABLE_CLEARANCE,BOARD_VERTICAL_LIFT,TABLE_HEIGHT,TABLE_RADIUS,BOARD_FRAME_THICKNESS,BOARD_FRAME_SIDE_WIDTH,BOARD_FRAME_DEPTH,TOKEN_THICKNESS,TOKEN_SIZE_BOOST};')(THREE);
const v = new THREE.Vector3();
for (const [rows,cols] of [[6,7],[7,8]]) {
  test(`${rows}x${cols}: actual grounded skids and rails stay on the table and clear cells and reserves`, () => {
    const s = K.BOARD_AND_CHIPS_SCALE;
    const width=(1.08+cols*.19)*s*K.BOARD_VISUAL_SIZE_BOOST;
    const height=(.92+rows*.20)*s*K.BOARD_VISUAL_SIZE_BOOST;
    const bottom=K.TABLE_HEIGHT+K.BOARD_TABLE_CLEARANCE+K.BOARD_VERTICAL_LIFT;
    const table=createArenaTable({radius:K.TABLE_RADIUS,surfaceY:K.TABLE_HEIGHT});
    table.group.updateMatrixWorld(true);
    const rail=new THREE.MeshStandardMaterial(), sole=new THREE.MeshStandardMaterial();
    const support=createGroundedBoardSupport({boardWidth:width,boardHeight:height,boardBottomY:bottom,tableHeight:K.TABLE_HEIGHT,
      frameThickness:K.BOARD_FRAME_THICKNESS,sideWidth:K.BOARD_FRAME_SIDE_WIDTH,frameDepth:K.BOARD_FRAME_DEPTH,visualScale:s,
      railMaterial:rail,soleMaterial:sole});
    support.group.updateMatrixWorld(true);
    assert.equal(support.group.children.length,7); // same count as former seven lower/support meshes
    assert.equal(support.group.children.filter(mesh=>mesh.castShadow).length,2);
    const boxes=support.group.children.map(mesh=>new THREE.Box3().setFromObject(mesh,true));
    const newMinY=Math.min(...boxes.map(box=>box.min.y));
    assert.ok(Math.abs(newMinY-K.TABLE_HEIGHT)<1e-7);
    let minInnerCloth=Infinity,minReserve=Infinity;
    const radius=Math.min(width/cols,height/rows)*.285;
    const reserveRadius=radius*3.1;
    const reserveZ=K.TABLE_RADIUS*.53;
    for (const mesh of support.group.children) {
      const positions=mesh.geometry.getAttribute('position');
      for (let i=0;i<positions.count;i++){
        v.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
        assert.ok(v.y>=K.TABLE_HEIGHT-1e-7);
        minInnerCloth=Math.min(minInnerCloth,K.TABLE_RADIUS*.887-Math.hypot(v.x,v.z));
        for(const z of [reserveZ,-reserveZ])for(const x of [-reserveRadius,0,reserveRadius]){
          minReserve=Math.min(minReserve,Math.hypot(v.x-x,v.z-z)-radius);
        }
      }
    }
    assert.ok(minInnerCloth>.01,'footprint fits real textile insert');
    assert.ok(minReserve>.01,'reserve pickups are clear');
    const soles=support.group.children.filter(mesh=>mesh.name==='table contact sole');
    const ray=new THREE.Raycaster();
    for(const mesh of soles) {
      const box=new THREE.Box3().setFromObject(mesh,true);
      assert.ok(Math.abs(box.min.y-K.TABLE_HEIGHT)<1e-7);
      ray.set(new THREE.Vector3(mesh.position.x,K.TABLE_HEIGHT+.1,mesh.position.z),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObject(table.group,true)[0];
      assert.ok(hit);
      assert.ok(Math.abs(hit.point.y-K.TABLE_HEIGHT)<1e-7);
    }
    const token=createMoldedTokenGeometry(radius,K.TOKEN_THICKNESS,K.TOKEN_SIZE_BOOST);
    token.computeBoundingBox();
    const r=token.boundingBox.max.x;
    const chipBottom=bottom+height/rows/2-r;
    for(const mesh of support.group.children.filter(mesh=>mesh.name!=='side post')){
      assert.ok(new THREE.Box3().setFromObject(mesh,true).max.y < chipBottom,
        'skids, sole and bottom crossrail clear lowest chip envelope');
    }
    for(const mesh of support.group.children.filter(mesh=>mesh.name==='side post')){
      const box=new THREE.Box3().setFromObject(mesh,true);
      assert.ok(Math.min(Math.abs(box.min.x),Math.abs(box.max.x))>=width/2-1e-7);
      assert.ok(Math.abs(box.max.y-(bottom+height+K.BOARD_FRAME_THICKNESS))<1e-7);
    }
    const oldLegHeight=height*.66, oldLegY=bottom-.12*s/2-oldLegHeight/2-.02*s;
    const oldLeg=new THREE.Mesh(createRoundedBoardFrameGeometry(.16*s,oldLegHeight,.2*s),rail);
    oldLeg.position.y=oldLegY;
    oldLeg.updateMatrixWorld(true);
    const oldMinY=new THREE.Box3().setFromObject(oldLeg,true).min.y;
    assert.ok(oldMinY < K.TABLE_HEIGHT-.1);
    const supportFootDepth=new THREE.Box3().setFromObject(soles[0],true).getSize(v).z;
    const oldFootDepth=.28*s;
    assert.ok(supportFootDepth>oldFootDepth*4);
    const geometrySet=new Set(support.group.children.map(m=>m.geometry));
    const disposed=[];
    geometrySet.forEach(g=>g.addEventListener('dispose',()=>disposed.push(g)));
    table.group.add(support.group);
    support.dispose(); support.dispose();
    assert.equal(support.group.parent,null);
    assert.equal(disposed.length,geometrySet.size);
    console.log(JSON.stringify({rows,cols,oldPenetration:(K.TABLE_HEIGHT-oldMinY),newPenetration:Math.max(0,K.TABLE_HEIGHT-newMinY),oldFootDepth,newContactDepth:supportFootDepth,minInnerCloth,minReserve,boardHeight:height,tableHeight:K.TABLE_HEIGHT}));
    token.dispose();oldLeg.geometry.dispose();rail.dispose();sole.dispose();table.dispose();
  });
}
test('Four in Row uses grounded support at the existing table height and disposes only its owned geometry',()=>{
  assert.match(src,/boardSupport = createGroundedBoardSupport\(\{\s*boardWidth, boardHeight, boardBottomY, tableHeight: TABLE_HEIGHT/);
  assert.match(src,/boardGroup\.add\(boardSupport\.group\)/);
  assert.match(src,/controls\.dispose\(\);\s*boardSupport\.dispose\(\);/);
  assert.doesNotMatch(src,/const legHeight = boardHeight \* 0\.66/);
});
