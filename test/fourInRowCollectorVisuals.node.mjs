import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {createMoldedTokenGeometry} from '../webapp/src/games/fourinrow/boardVisuals.mjs';
import {reserveCapacity,reservePosition,advanceHumanPlacement,RELEASE_TIME} from '../webapp/src/games/fourinrow/humanPresentation.ts';
import {FOUR_IN_ROW_BOARD_FINISH_OPTIONS,FOUR_IN_ROW_BOARD_FRAME_FINISH_OPTIONS,FOUR_IN_ROW_RING_FINISH_OPTIONS,FOUR_IN_ROW_BATTLE_DEFAULT_UNLOCKS,FOUR_IN_ROW_BATTLE_STORE_ITEMS} from '../webapp/src/config/fourInRowInventoryConfig.js';
import {MURLAN_TABLE_FINISHES} from '../webapp/src/config/murlanTableFinishes.js';
const source=fs.readFileSync(new URL('../webapp/src/pages/Games/FourInRowRoyal.jsx',import.meta.url),'utf8');
const k=new Function('THREE',source.slice(source.indexOf('const MODEL_SCALE'),source.indexOf('const DRACO_DECODER_PATH'))+'return {BOARD_AND_CHIPS_SCALE,BOARD_VISUAL_SIZE_BOOST,TOKEN_SIZE_BOOST,TOKEN_THICKNESS,BOARD_SLOT_GAP,BOARD_TABLE_CLEARANCE,BOARD_VERTICAL_LIFT,TABLE_HEIGHT,TABLE_RADIUS};')(THREE);
test('new free finishes preserve every previous finish and the former free selections',()=>{
  assert.deepEqual(FOUR_IN_ROW_BOARD_FINISH_OPTIONS.slice(1),MURLAN_TABLE_FINISHES);
  assert.deepEqual(FOUR_IN_ROW_BOARD_FRAME_FINISH_OPTIONS.slice(1),MURLAN_TABLE_FINISHES);
  assert.deepEqual(FOUR_IN_ROW_BATTLE_DEFAULT_UNLOCKS.boardFinish,['royalWalnutSatin',MURLAN_TABLE_FINISHES[0].id]);
  assert.deepEqual(FOUR_IN_ROW_BATTLE_DEFAULT_UNLOCKS.ringFinish,['champagneBrass','chrome']);
  assert.equal(FOUR_IN_ROW_RING_FINISH_OPTIONS[0].price,0);
  assert.equal(FOUR_IN_ROW_BOARD_FINISH_OPTIONS[0].price,0);
  assert.ok(!FOUR_IN_ROW_BATTLE_STORE_ITEMS.some(i=>i.optionId==='royalWalnutSatin'||i.optionId==='champagneBrass'));
});
test('luxury chip exact unchanged envelope, all stacks and legal vertical drop contacts',()=>{
 let checked=0,minSlot=Infinity,minStack=Infinity;
 for(const [rows,cols] of [[6,7],[7,8]]){
   const width=(1.08+cols*.19)*k.BOARD_AND_CHIPS_SCALE*k.BOARD_VISUAL_SIZE_BOOST;
   const height=(.92+rows*.2)*k.BOARD_AND_CHIPS_SCALE*k.BOARD_VISUAL_SIZE_BOOST;
   const xStep=width/cols,yStep=height/rows,radius=Math.min(xStep,yStep)*.285;
   const g=createMoldedTokenGeometry(radius,k.TOKEN_THICKNESS,k.TOKEN_SIZE_BOOST);
   const nominalR=Math.max(radius*.94*k.TOKEN_SIZE_BOOST,radius*.9*k.TOKEN_SIZE_BOOST+k.TOKEN_THICKNESS*.1*k.TOKEN_SIZE_BOOST);
   const p=g.getAttribute('position');
   let maxR=0,maxY=0;
   for(let i=0;i<p.count;i++){maxR=Math.max(maxR,Math.hypot(p.getX(i),p.getZ(i)));maxY=Math.max(maxY,Math.abs(p.getY(i)));}
   assert.ok(Math.abs(maxR-nominalR)<1e-8);assert.ok(Math.abs(maxY-.535*k.TOKEN_THICKNESS)<1e-8);assert.equal(g.index.count/3,2688);
   assert.ok(2*maxR<xStep&&2*maxR<yStep);
   const cap=reserveCapacity(rows,cols),thickness=k.TOKEN_THICKNESS*1.16;
   for(const token of ['player','ai'])for(let i=0;i<cap;i++)for(let j=0;j<i;j++){
     const a=reservePosition(i,token,cap,radius,thickness,k.TABLE_HEIGHT,k.TABLE_RADIUS),b=reservePosition(j,token,cap,radius,thickness,k.TABLE_HEIGHT,k.TABLE_RADIUS);
     if(Math.abs(a.x-b.x)<1e-9){const gap=Math.abs(a.y-b.y)-2*maxY;assert.ok(gap>0);minStack=Math.min(minStack,gap);}
     else assert.ok(Math.abs(a.x-b.x)>2*maxR);
     checked++;
   }
   const bottom=k.TABLE_HEIGHT+k.BOARD_TABLE_CLEARANCE+k.BOARD_VERTICAL_LIFT;
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
     const x=-width/2+(col+.5)*xStep,target=new THREE.Vector3(x,bottom+height-(row+.5)*yStep,0),columnTop=new THREE.Vector3(x,bottom+height+yStep*.62,0);
     const from=reservePosition(cap-1,'player',cap,radius,thickness,k.TABLE_HEIGHT,k.TABLE_RADIUS);
     const mesh=new THREE.Group();const action={mesh,token:'player',from,columnTop,target,motionTime:0,chipRadius:radius,chipThickness:k.TOKEN_THICKNESS,elapsed:0,phase:'preview',previewDuration:0,dropDuration:.5,bounceHeight:0.01};
     let landed=0;
     for(let n=0;n<300;n++){
       const result=advanceHumanPlacement(action,1/120);
       if(action.motionTime>=RELEASE_TIME){assert.ok(Math.abs(mesh.rotation.x-Math.PI/2)<.00801);assert.ok(mesh.position.y>=target.y-1e-9);mesh.updateMatrix(); const v=new THREE.Vector3(); let zMax=0; for(let vi=0;vi<p.count;vi++){v.fromBufferAttribute(p,vi).applyMatrix4(mesh.matrix);zMax=Math.max(zMax,Math.abs(v.z));} const gap=k.BOARD_SLOT_GAP/2-zMax;assert.ok(gap>0);minSlot=Math.min(gap,minSlot);checked++;}
       landed+=Number(result.landed);if(result.finished)break;
     }
     assert.equal(landed,1);assert.ok(mesh.position.equals(target));
   }
   g.dispose();
 }
 console.log({checked,minSlot,minStack});
});
