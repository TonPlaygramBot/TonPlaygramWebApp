import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {build} from 'esbuild';
const {outputFiles}=await build({stdin:{contents:`
export * as T from 'three';
export {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
export * as ath from './athlete';
export * as eng from './engine';
export * as eq from '../shared/racketEquipment';
export {DETAILED_TENNIS_FIT,DETAILED_TENNIS_ID} from './detailedLocalActor.mjs';
export {placeHeldServeBall} from './heldServeBall';
`,resolveDir:new URL('../webapp/src/games/tennis/',import.meta.url).pathname},bundle:true,write:false,platform:'node',format:'esm'});
const {T,GLTFLoader,ath,eng,eq,DETAILED_TENNIS_FIT,DETAILED_TENNIS_ID,placeHeldServeBall}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
test('pinned optional athletic tennis pose grounds shoes and preserves engine state through both seats',async()=>{
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});globalThis.ProgressEvent=class{};
const buf=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/population/neutral-detail-athletic-ac27945a.glb',import.meta.url));assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),'ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6');const {scene:model}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'');
const root=new T.Group(),racket=eq.createTennisRacket(0xdcff47).racket;const rig=ath.bindTuriAthlete(model,DETAILED_TENNIS_FIT);root.add(model,racket);root.updateMatrixWorld(true);const v=new T.Vector3();let footSamples=[],hand={l:[],r:[]},bind=[];
model.traverse(o=>{if(!o.isSkinnedMesh)return;const {position,skinIndex,skinWeight}=o.geometry.attributes;for(let i=0;i<position.count;i++){o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld);if(v.y<.19)footSamples.push([o,i]);let names=[];let a=0,b=0;for(let j=0;j<4;j++){const bone=o.skeleton.bones[skinIndex.array[i*4+j]],w=skinWeight.array[i*4+j];if(!bone)continue;const n=bone.name.toLowerCase();if(n.includes('righthand'))a+=w;if(n.includes('lefthand'))b+=w;if(w>.25)names.push(n);}if(a>.5)hand.r.push([o,i,names[0]]);if(b>.5)hand.l.push([o,i,names[0]]);}});
const profile=[[-.077,.025],[-.07,.026],[-.059,.022],[.145,.022],[.151,.015]];const radiusAt=y=>{for(let i=1;i<profile.length;i++)if(y<=profile[i][0])return T.MathUtils.lerp(profile[i-1][1],profile[i][1],(y-profile[i-1][0])/(profile[i][0]-profile[i-1][0]));return .015};
function contact(arr){let penetration=0,count=0,near=0,regions=new Set();for(const [m,i,n] of arr){m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);racket.worldToLocal(v);if(v.y<-.077||v.y>.151)continue;const radius=radiusAt(v.y)*Math.cos(Math.PI/8);let d=-Infinity;for(let k=0;k<8;k++){const a=(k+.5)*Math.PI/4;d=Math.max(d,v.x*Math.cos(a)+v.z*Math.sin(a)-radius);}const p=Math.min(-d,v.y+.077,.151-v.y);penetration=Math.max(penetration,p);if(p>.001)count++;if(Math.abs(d)<.004){near++;regions.add(n);}}return {penetration,count,near,regions:regions.size};}
let times=[],finite=0;let out={fit:rig.detail,boots:rig.boots,footSamples:footSamples.length,right:hand.r.length,left:hand.l.length,frames:[]};for(const seat of [0,1]){let s=eng.createMatch({ai:false,seed:12345});if(seat===1){const players=s.players.map(p=>({...p}));for(let n=0;n<2;n++){const p=players[1-n];Object.assign(s.players[n],p,{x:-p.x,z:-p.z,targetX:-p.targetX,targetZ:-p.targetZ});}Object.assign(s.ball,{x:-s.ball.x,z:-s.ball.z,last:1});s.score.server=1;}root.rotation.y=seat===0?Math.PI:0;let lastX=0,lastZ=0,across=0,ahead=0,stride=0;for(let i=0;i<900;i++){if(i%12===0)eng.setInput(s,seat,{...eng.neutralInput(),swing:i+1,shot:['flat','topspin','slice'][Math.floor(i/120)%3],power:.7,aim:Math.sin(i/80)*.65});if(i%12===0)eng.setInput(s,1-seat,{...eng.neutralInput(),swing:i+1,shot:'topspin',power:.7,aim:Math.cos(i/90)*.65});eng.advance(s,1/60);const p=s.players[seat];root.position.set(p.x,0,p.z);const dx=p.x-lastX,dz=p.z-lastZ,travel=Math.hypot(dx,dz),walking=s.phase==='rally'&&travel<.9,blend=walking?1-Math.exp(-23/60):1,velocity=walking?-eng.side(seat)/Math.max(.001,1/60,travel/9):0;across+=(dx*velocity-across)*blend;ahead+=(dz*velocity-ahead)*blend;stride+=(walking?travel:0)*4.55;lastX=p.x;lastZ=p.z;
const saved=JSON.stringify(s),t0=performance.now();ath.poseAthlete(rig,root,racket,s,seat,stride,across,ahead);root.updateMatrixWorld(true);times.push(performance.now()-t0);assert.equal(JSON.stringify(s),saved);if(i%30===0){model.traverse(o=>{if(!o.isSkinnedMesh)return;for(let j=0;j<o.geometry.attributes.position.count;j++){o.getVertexPosition(j,v).applyMatrix4(o.matrixWorld);assert.ok(Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z));finite++;}});}let floor=Infinity;for(const [m,j] of footSamples){m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);floor=Math.min(floor,v.y);}let serveBall;
if(rig.servePalm&&s.score.server===seat&&(s.phase==='serve'||s.phase==='toss')){
 const scale=s.phase==='serve'?.52:.52+.48*T.MathUtils.smoothstep(s.time-s.phaseAt,0,.4);
 const grip=s.phase==='serve'?1:1-T.MathUtils.smoothstep(s.time-s.phaseAt,.04,.15);
 const rendered=new T.Vector3(s.ball.x-eng.side(s.score.server)*ath.holdOffset(s),s.ball.y,s.ball.z);
 placeHeldServeBall(rendered,new T.Vector3(),rig.servePalm,DETAILED_TENNIS_ID,scale,s);
 let min=Infinity;for(const [m,j] of hand.l){m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);min=Math.min(min,v.distanceTo(rendered)-eng.BALL_RADIUS*scale);}serveBall={min,grip};
}
out.frames.push({seat,i,serveBall,racket:racket.position.toArray(),racketQ:racket.quaternion.toArray(),ball:[s.ball.x,s.ball.y,s.ball.z],root:root.position.toArray(),string:racket.localToWorld(new T.Vector3(0,eq.STRING_CENTRE,0)).toArray(),frozen:rig.contact&&{...rig.contact},phase:s.phase,contact:rig.contact?.serve?'serve':rig.contact?.wing===1?'backhand':rig.contact?'forehand':null,t:s.time-s.phaseAt,age:s.time-p.swingAt,feet:floor,r:contact(hand.r),l:contact(hand.l),palm:rig.servePalm?.center.toArray(),normal:rig.servePalm?.normal.toArray()});}}

assert.equal(out.frames.length,1800);
assert.equal(finite,1334940);
assert.ok(out.frames.every(f=>f.feet>=.008));
assert.ok(out.frames.every(f=>f.r.penetration<.0013&&f.r.near>=83&&f.r.regions>=7));
assert.ok(out.frames.every(f=>f.l.penetration===0));
for(const contact of ['serve','forehand','backhand'])assert.ok(out.frames.some(f=>f.contact===contact));
const held=out.frames.filter(f=>f.serveBall&&f.serveBall.grip>.9);
assert.ok(held.length>=6&&held.every(f=>f.serveBall.min>=0&&f.serveBall.min<=.006));
assert.ok(out.frames.some(f=>f.contact==='serve'&&f.feet>.25));
});
