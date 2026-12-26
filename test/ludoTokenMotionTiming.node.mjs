import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {createFallbackLudoToken} from '../webapp/src/utils/ludoTokenPresentation.ts';

const source=fs.readFileSync(new URL('../webapp/src/pages/Games/LudoBattleRoyal.jsx',import.meta.url),'utf8');
const start=source.indexOf('      if (state?.animation?.active) {');
const end=source.indexOf('      const actorState = seatedHumanActionRef.current;',start);
assert.ok(start>=0&&end>start);
const phase=Number(source.match(/const TOKEN_STEP_JUMP_PHASE = ([^;]+);/)[1]);
const peak=Number(source.match(/const TOKEN_STEP_JUMP_HEIGHT = ([^;]+);/)[1]);

function playFixture(hz,steps,{longFrame=false,piece='p',promise=false}={}){
 const token=createFallbackLudoToken(piece,0xad52f1);
 const positions=Array.from({length:steps+1},(_,i)=>new THREE.Vector3(Math.min(i,2)*.075,.0185,Math.max(0,i-2)*.075));
 token.position.copy(positions[0]);
 const segments=positions.slice(1).map((to,i)=>({from:positions[i],to,duration:.34}));
 const landed=[];
 let sounds=0,completions=0,stackUpdates=0,elapsed=0,frames=0,firstMotion=null;
 const state={animation:{active:true,token,segments,segment:0,elapsed:0,onComplete:()=>{completions++;return promise?Promise.resolve():undefined;}}};
 const deps={THREE,animTemp:new THREE.Vector3(),animDir:new THREE.Vector3(),animLook:new THREE.Vector3(),
 TOKEN_STEP_JUMP_PHASE:phase,TOKEN_STEP_JUMP_HEIGHT:peak,
 clearAnimationHighlights:()=>{},
 updateAnimationHighlight:(_anim,index)=>{
   assert.equal(index,landed.length);
   assert.ok(token.position.distanceTo(segments[index].to)<1e-9);
   landed.push(index);
 },
 playTokenStepSound:()=>sounds++,
 updateTokenStacks:()=>stackUpdates++};
 const frame=Function(...Object.keys(deps),'state','delta',source.slice(start,end)).bind(null,...Object.values(deps),state);
 while(state.animation){
   const delta=longFrame&&frames===0?.75:1/hz;
   frame(delta);elapsed+=delta;frames++;
   if(firstMotion===null&&token.position.distanceTo(positions[0])>1e-5)firstMotion=elapsed;
   assert.ok(token.position.toArray().every(Number.isFinite));
   const bounds=new THREE.Box3().setFromObject(token,true);
   assert.ok(bounds.min.y>=.0185-1e-7,'token penetrated playing surface');
   assert.ok(bounds.min.y<=.0185+peak+1e-7,'peak lift exceeded original envelope');
   assert.ok(frames<1200,'animation never finished');
 }
 assert.equal(sounds,steps);assert.equal(landed.length,steps);assert.equal(completions,1);
 assert.ok(token.position.distanceTo(positions.at(-1))<1e-9);
 assert.ok(elapsed>=steps*.34-1e-9&&elapsed<=steps*.34+1/hz+1e-9,'landing discarded time');
 assert.ok(firstMotion<.12||longFrame,'token was motionless through the expected takeoff');
 return {elapsed,firstMotion,stackUpdates:()=>stackUpdates};
}

test('actual host frame preserves one landing, one pulse, all legal centres and exact duration at 30–240 Hz',()=>{
 for(const hz of [30,50,60,90,120,144,240])
  for(let steps=1;steps<=6;steps++){
    const result=playFixture(hz,steps,{piece:['p','r','n','b','q','k'][steps-1]});
    assert.equal(result.stackUpdates(),1);
  }
});
test('actual host carries long frames through several steps and finishes asynchronous presentation once',async()=>{
 const result=playFixture(30,6,{longFrame:true,piece:'k',promise:true});
 assert.equal(result.stackUpdates(),0);
 await Promise.resolve();
 assert.equal(result.stackUpdates(),1);
});
