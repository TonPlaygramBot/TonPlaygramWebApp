import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {build} from 'esbuild';
import {listArenaCharacters} from '../webapp/src/config/arenaCivilianCharacters.mjs';

const {outputFiles}=await build({stdin:{contents:`
export * as T from 'three';
export {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
export * as ath from './athlete';
export * as eng from './engine';
export * as eq from '../shared/racketEquipment';
export {calibrateHandRig} from '../chess/anatomicalHand';
export * from './detailedLocalActor.mjs';
export {placeHeldServeBall,heldServeBallClearance} from './heldServeBall';
`,resolveDir:new URL('../webapp/src/games/tennis/',import.meta.url).pathname},bundle:true,write:false,platform:'node',format:'esm'});
const {T,GLTFLoader,ath,eng,eq,calibrateHandRig,detailedTennisProfile,detailedTennisAppearances,BROADBUILD_TENNIS_FIT,BROADBUILD_TENNIS_SHA,BROADBUILD_TENNIS_ID,CASUAL_WOMAN_TENNIS_ID,CASUAL_WOMAN_TENNIS_SHA,CASUAL_WOMAN_TENNIS_FIT,CASUAL_CITIZEN_TENNIS_ID,CASUAL_CITIZEN_TENNIS_SHA,CASUAL_CITIZEN_TENNIS_FIT,DETAILED_TENNIS_ID,placeHeldServeBall,heldServeBallClearance}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));

test('held-ball production helper preserves original 48mm placement without a verified override',()=>{
  const palm={center:new T.Vector3(1,2,3),normal:new T.Vector3(0,1,0)},outside=new T.Vector3(10,11,12),scratch=new T.Vector3();
  for(const id of [undefined,'/assets/tirana-streets/players/turi.glb',DETAILED_TENNIS_ID,BROADBUILD_TENNIS_ID,'unknown','neutral-detail-female-v2']){
    assert.equal(heldServeBallClearance(id),.048);
    for(const phase of ['serve','toss','rally','point'])for(const delta of [0,.049,.08,.149,.2])for(const scale of [.52,.71,1]){
      const state={phase,time:1+delta,phaseAt:1},input=outside.clone();
      const prior=outside.clone();
      if(phase==='serve'||phase==='toss'){const grip=phase==='serve'?1:1-T.MathUtils.smoothstep(state.time-state.phaseAt,.04,.15);
        if(grip>0)prior.lerp(palm.center.clone().addScaledVector(palm.normal,eng.BALL_RADIUS*scale+.048),grip);}
      placeHeldServeBall(input,scratch,palm,id,scale,state);assert.deepEqual(input.toArray(),prior.toArray());
    }
  }
  assert.equal(heldServeBallClearance(CASUAL_WOMAN_TENNIS_ID),.0475);
  const state={phase:'serve',time:1,phaseAt:1},before=JSON.stringify({state,palm});
  const input=outside.clone();placeHeldServeBall(input,scratch,palm,CASUAL_WOMAN_TENNIS_ID,.52,state);
  assert.deepEqual(input.toArray(),outside.clone().lerp(palm.center.clone().addScaledVector(palm.normal,eng.BALL_RADIUS*.52+.0475),1).toArray());
  assert.equal(JSON.stringify({state,palm}),before);
});
const measured = [
  {id:BROADBUILD_TENNIS_ID,fit:BROADBUILD_TENNIS_FIT,sha:BROADBUILD_TENNIS_SHA,path:'neutral-detail-broadbuild-195a4aac.glb',bytes:7567576,triangles:34650,finite:1194420,maxFace:2},
  {id:CASUAL_WOMAN_TENNIS_ID,fit:CASUAL_WOMAN_TENNIS_FIT,sha:CASUAL_WOMAN_TENNIS_SHA,path:'neutral-detail-female-7540d6ed.glb',bytes:8044904,triangles:40612,finite:1437120,maxFace:3},
  {id:CASUAL_CITIZEN_TENNIS_ID,fit:CASUAL_CITIZEN_TENNIS_FIT,sha:CASUAL_CITIZEN_TENNIS_SHA,path:'neutral-detail-male-ab894360.glb',bytes:7974196,triangles:46766,finite:1624320,maxFace:3}
];
const admitted = listArenaCharacters('tennisroyal','sport-local-player');
assert.equal(detailedTennisAppearances().length, 15);
for (const { id, triangles } of admitted) {
  if (measured.some(profile => profile.id === id)) continue;
  const { fit, bytes, sha256: sha, url } = detailedTennisProfile(id);
  measured.push({id, fit, bytes, sha, path: url.split('/').pop(), triangles, maxFace:3});
}
assert.equal(measured.length, 15);
for (const profile of measured) test('exact '+profile.id+' grip keeps all five distal pads on the real racket through both seats',async()=>{
  const {fit,sha}=profile;
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
  globalThis.ProgressEvent=class{};
  const buf=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/population/'+profile.path,import.meta.url));
  assert.equal(buf.length,profile.bytes);assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),sha);
  const {digits,...uniform}=fit;
  async function mount(profile){
    const {scene:model}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'');
    const root=new T.Group(),racket=eq.createTennisRacket(0xdcff47).racket,rig=ath.bindTuriAthlete(model,profile);
    root.add(model,racket);root.updateMatrixWorld(true);
    return {root,racket,rig,model,wrist:rig.bones.get('hand_r')};
  }
  const {model,root,racket,rig,wrist}=await mount(fit),baseline=await mount(uniform),v=new T.Vector3();
  const names=['Thumb','Index','Middle','Ring','Pinky'],handRig={rightHand:wrist};
  for(const d of names)handRig['right'+d]=[1,2,3].map(n=>rig.bones.get(d.toLowerCase()+'_0'+n+'_r'));
  const hp=calibrateHandRig(handRig).right;
  const wristQ=wrist.getWorldQuaternion(new T.Quaternion()),inward=hp.inward.clone().applyQuaternion(wristQ),radial=hp.radial.clone().applyQuaternion(wristQ);
  const right=[],left=[],pads=Object.fromEntries(names.map(d=>[d,[]])),feet=[];
  for(const side of ['l','r'])for(const e of rig.soles[side])feet.push([e.mesh,e.index]);
  let meshDraws=0,bones=0,triCount=0;
  model.traverse(m=>{
    if(m.isBone)bones++;if(!m.isSkinnedMesh)return;
    meshDraws++;triCount+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
    const a=m.geometry.attributes,nm=new T.Matrix3().getNormalMatrix(m.matrixWorld);
    for(let j=0;j<a.position.count;j++){
      let sums=Object.fromEntries(names.map(n=>[n,[0,0,0]])),r=0,l=0;
      for(let k=0;k<4;k++){
        const b=m.skeleton.bones[a.skinIndex.array[j*4+k]],w=a.skinWeight.array[j*4+k];
        if(!b)continue;
        if(/RightHand/i.test(b.name))r+=w;if(/LeftHand/i.test(b.name))l+=w;
        const match=b.name.match(/RightHand(Thumb|Index|Middle|Ring|Pinky)([123])/i);
        if(match){const name=names.find(n=>n.toLowerCase()===match[1].toLowerCase());sums[name][+match[2]-1]+=w;}
      }
      if(l>.5)left.push([m,j]);if(r<.55)continue;
      const d=names.reduce((best,n)=>sums[n].reduce((a,b)=>a+b,0)>sums[best].reduce((a,b)=>a+b,0)?n:best,names[0]);
      const weights=sums[d],total=weights.reduce((a,b)=>a+b,0),section=weights.indexOf(Math.max(...weights));right.push([m,j]);
      const normal=new T.Vector3().fromBufferAttribute(a.normal,j).applyNormalMatrix(nm);
      // Identify palmar distal pad samples from the bind-pose surface normals,
      // not simply an unrelated region/vertex somewhere near the racket.
      if(total>.5&&section===2&&normal.dot(d==='Thumb'?radial.clone().negate():inward)>.15)pads[d].push([m,j]);
    }
  });
  assert.equal(meshDraws,8);assert.equal(bones,52);assert.equal(triCount,profile.triangles);
  if(profile.id===BROADBUILD_TENNIS_ID){assert.equal(right.length,1774);assert.deepEqual(names.map(d=>pads[d].length),[43,43,33,37,37]);}
  else assert.ok(right.length>1000&&names.every(d=>pads[d].length>=7));
  // Read the exact indexed generated grip from racketEquipment (octagonal
  // profile including all nine wrap grooves and butt/end geometry).
  const grip=racket.children.filter(o=>o.isMesh)[3].geometry,positions=grip.attributes.position,index=grip.index;
  assert.equal(positions.count,384);assert.equal(index.count,1104);
  const rowsMap=new Map(),triangles=[];
  for(let i=0;i<positions.count;i++){
    v.fromBufferAttribute(positions,i);
    const y=Math.round(v.y*1e6)/1e6;rowsMap.set(y,Math.max(rowsMap.get(y)??0,Math.hypot(v.x,v.z)));
  }
  const rows=[...rowsMap].sort((a,b)=>a[0]-b[0]);assert.equal(rows.length,23);
  for(let i=0;i<index.count;i+=3){
    const tri=new T.Triangle(...[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(positions,index.getX(i+j))));
    if(tri.getArea()>1e-12)triangles.push(tri);
  }
  const dirs=Array.from({length:8},(_,i)=>new T.Vector3(Math.cos((i+.5)*Math.PI/4),0,Math.sin((i+.5)*Math.PI/4)));
  const cp=new T.Vector3(),cos=Math.cos(Math.PI/8);
  function distance(q,exact=false){
    const lo=rows[0][0],hi=rows.at(-1)[0],y=T.MathUtils.clamp(q.y,lo,hi),n=Math.max(1,rows.findIndex(a=>a[0]>=y));
    const a=rows[n-1],b=rows[n],r=T.MathUtils.lerp(a[1],b[1],(y-a[0])/(b[0]-a[0]));
    let d=-Infinity,face=0;for(let i=0;i<8;i++){const f=q.dot(dirs[i])-r*cos;if(f>d){d=f;face=i;}}
    d=Math.max(d,lo-q.y,q.y-hi);
    if(exact){let best=Infinity;for(const t of triangles){t.closestPointToPoint(q,cp);best=Math.min(best,cp.distanceToSquared(q));}d=Math.sqrt(best)*(d>=0?1:-1);}
    return {d,face};
  }
  function local([m,i]){return racket.worldToLocal(m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld));}
  let heldMin=Infinity,heldMax=-Infinity,oldHeldMax=-Infinity,shirtClearance=Infinity;
  let frames=0,exactFrames=0,finite=0,minFeet=Infinity,held=0,maxRight=0,maxExact=0,types=new Set(),minPads=Object.fromEntries(names.map(d=>[d,Infinity]));const faces=Object.fromEntries(names.map(d=>[d,new Set()]));
  for(const seat of [0,1]){
    const s=eng.createMatch({ai:false,seed:12345});
    if(seat===1){const players=s.players.map(p=>({...p}));for(let n=0;n<2;n++){const p=players[1-n];Object.assign(s.players[n],p,{x:-p.x,z:-p.z,targetX:-p.targetX,targetZ:-p.targetZ});}Object.assign(s.ball,{x:-s.ball.x,z:-s.ball.z,last:1});s.score.server=1;}
    root.rotation.y=baseline.root.rotation.y=seat===0?Math.PI:0;
    let lastX=0,lastZ=0,across=0,ahead=0,stride=0;
    for(let i=0;i<900;i++){
      if(i%12===0){eng.setInput(s,seat,{...eng.neutralInput(),swing:i+1,shot:['flat','topspin','slice'][Math.floor(i/120)%3],power:.7,aim:Math.sin(i/80)*.65});eng.setInput(s,1-seat,{...eng.neutralInput(),swing:i+1,shot:'topspin',power:.7,aim:Math.cos(i/90)*.65});}
      eng.advance(s,1/60);const p=s.players[seat];
      root.position.set(p.x,0,p.z);baseline.root.position.copy(root.position);
      const dx=p.x-lastX,dz=p.z-lastZ,travel=Math.hypot(dx,dz),walking=s.phase==='rally'&&travel<.9,blend=walking?1-Math.exp(-23/60):1,velocity=walking?-eng.side(seat)/Math.max(.001,1/60,travel/9):0;
      across+=(dx*velocity-across)*blend;ahead+=(dz*velocity-ahead)*blend;stride+=(walking?travel:0)*4.55;lastX=p.x;lastZ=p.z;
      const saved=JSON.stringify(s);
      ath.poseAthlete(rig,root,racket,s,seat,stride,across,ahead);root.updateMatrixWorld(true);
      ath.poseAthlete(baseline.rig,baseline.root,baseline.racket,s,seat,stride,across,ahead);baseline.root.updateMatrixWorld(true);
      // The model-specific grip changes only right finger bones, not wrist,
      // racket, serve palm, position, physics, engine state or left hand.
      assert.equal(JSON.stringify(s),saved);assert.deepEqual(root.matrixWorld.elements,baseline.root.matrixWorld.elements);
      assert.deepEqual(wrist.matrixWorld.elements,baseline.wrist.matrixWorld.elements);assert.deepEqual(racket.matrixWorld.elements,baseline.racket.matrixWorld.elements);
      assert.deepEqual(rig.servePalm?.center.toArray(),baseline.rig.servePalm?.center.toArray());
      const type=rig.contact?.serve?'serve':rig.contact?.wing===1?'backhand':rig.contact?'forehand':null;if(type)types.add(type);
      const exact=i%30===0;if(exact)exactFrames++;
      let penetration=0;
      for(const r of right)penetration=Math.max(penetration,-distance(local(r),exact).d);
      if(exact)maxExact=Math.max(maxExact,penetration);else maxRight=Math.max(maxRight,penetration);
      assert.ok(penetration<.0003);
      for(const d of names){
        let near=0;for(const r of pads[d]){const q=distance(local(r));if(Math.abs(q.d)<.004){near++;faces[d].add(q.face);}}
        minPads[d]=Math.min(minPads[d],near);assert.ok(near>=3);
      }
      for(const f of feet){const [m,j]=f;m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);minFeet=Math.min(minFeet,v.y);}
      for(const l of left)assert.ok(distance(local(l)).d>=0);
      if(rig.servePalm&&s.score.server===seat&&(s.phase==='serve'||s.phase==='toss')){
        const scale=s.phase==='serve'?.52:.52+.48*T.MathUtils.smoothstep(s.time-s.phaseAt,0,.4),grip=s.phase==='serve'?1:1-T.MathUtils.smoothstep(s.time-s.phaseAt,.04,.15);
        const rendered=new T.Vector3(s.ball.x-eng.side(s.score.server)*ath.holdOffset(s),s.ball.y,s.ball.z);
        const legacy=rendered.clone();placeHeldServeBall(rendered,new T.Vector3(),rig.servePalm,profile.id,scale,s);
        placeHeldServeBall(legacy,new T.Vector3(),rig.servePalm,undefined,scale,s);
        if(grip>.9){let min=Infinity,oldMin=Infinity;for(const [m,j] of left){m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);min=Math.min(min,v.distanceTo(rendered)-eng.BALL_RADIUS*scale);oldMin=Math.min(oldMin,v.distanceTo(legacy)-eng.BALL_RADIUS*scale);}assert.ok(min>=0&&min<=.006);heldMin=Math.min(heldMin,min);heldMax=Math.max(heldMax,min);oldHeldMax=Math.max(oldHeldMax,oldMin);held++;
          model.traverse(m=>{if(!m.isSkinnedMesh||!/suit/i.test(m.name))return;const vv=[];for(let j=0;j<m.geometry.attributes.position.count;j++)vv.push(m.getVertexPosition(j,new T.Vector3()).applyMatrix4(m.matrixWorld));const idx=m.geometry.index;let best=Infinity,sign=0;for(let k=0;k<idx.count;k+=3){const tr=new T.Triangle(...[0,1,2].map(n=>vv[idx.getX(k+n)]));if(tr.getArea()<1e-12)continue;const pt=tr.closestPointToPoint(rendered,new T.Vector3()),d=pt.distanceToSquared(rendered);if(d<best){best=d;sign=Math.sign(rendered.clone().sub(pt).dot(tr.getNormal(new T.Vector3())));}}shirtClearance=Math.min(shirtClearance,(profile.id===CASUAL_CITIZEN_TENNIS_ID?sign:1)*Math.sqrt(best)-eng.BALL_RADIUS*scale);});
        }
      }
      if(exact)model.traverse(m=>{if(!m.isSkinnedMesh)return;for(let j=0;j<m.geometry.attributes.position.count;j++){m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);assert.ok(Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z));finite++;}});
      frames++;
    }
  }
  assert.equal(frames,1800);assert.equal(exactFrames,60);if (profile.finite) assert.equal(finite,profile.finite); else assert.ok(finite > 0);
  assert.ok(minFeet>=.008);assert.ok(held>=6);assert.deepEqual([...types].sort(),['backhand','forehand','serve']);
  assert.ok([...faces.Thumb].every(f=>f>=6));for(const d of names.slice(1))assert.ok([...faces[d]].every(f=>f<=profile.maxFace));
  if(profile.id===CASUAL_WOMAN_TENNIS_ID)assert.ok(oldHeldMax>.006&&heldMax<.006);else if (heldServeBallClearance(profile.id) === .048) assert.equal(heldMax,oldHeldMax);
  assert.ok(Number.isFinite(shirtClearance)&&shirtClearance>=0);
  console.log({profile:profile.id,heldMin,heldMax,oldHeldMax,frames,exactFrames,finite,minFeet,held,maxRight,maxExact,minPads,shirtClearance});
});
