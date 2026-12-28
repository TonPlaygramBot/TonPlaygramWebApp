import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {build} from 'esbuild';
const render=fs.readFileSync(new URL('../webapp/src/games/tennis/render.ts',import.meta.url),'utf8');
const game=fs.readFileSync(new URL('../webapp/src/games/tennis/Game.tsx',import.meta.url),'utf8');
const begin=render.indexOf('  async selectDetailedLocalAppearance');
const end=render.indexOf('  private async loadActorModel',begin);
assert.ok(begin>=0&&end>begin);
const methods=render.slice(begin,end);
const {outputFiles}=await build({stdin:{contents:`
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {bindTuriAthlete} from './athlete';
import {racketArms} from './racketArms';
import {loadTennisMappedRig} from './mappedRig.mjs';
import {createDetailedTennisLoader,discardDetailedTennisModel,detailedTennisProfile,DETAILED_TENNIS_ID,CASUAL_WOMAN_TENNIS_ID,CASUAL_CITIZEN_TENNIS_ID,dataSaverEnabled} from './detailedLocalActor.mjs';
import {TURI_MODEL_URL} from '../../config/playerCharacter.js';
import {athleteUrl} from './assetLoader';
import {correctCasualWomanDepth} from '../shared/casualWomanMaterialDepth.mjs';
import {finishCitizenSurfaces} from '../shared/tableHumanSurfaces.mjs';
class SoftwareRenderer{}
export class Fixture{disposed=false;seat=0;quality='high';renderer={};actors=[];detailedEpoch=0;${methods}};
export {SoftwareRenderer,GLTFLoader,TURI_MODEL_URL};
export * from './detailedLocalActor.mjs';
export * from '../../config/arenaCivilianCharacters.mjs';
export * as T from 'three';
`,resolveDir:new URL('../webapp/src/games/tennis/',import.meta.url).pathname,loader:'ts'},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const {T,GLTFLoader,TURI_MODEL_URL}=api,host=api,cat=api;
test('Tennis optional appearance has one exact source and actor, default fallback, and fail-closed cancellation',async()=>{
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
  globalThis.ProgressEvent=class{};
  const savedFetch=globalThis.fetch;
  try {
const buf=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/population/neutral-detail-athletic-ac27945a.glb',import.meta.url));const bytes=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
let assertions=0;const equal=(a,b,msg)=>{assert.equal(a,b,msg);assertions++},ok=(v,msg)=>{assert.ok(v,msg);assertions++},same=(a,b,msg)=>{assert.deepEqual(a,b,msg);assertions++};
equal(crypto.createHash('sha256').update(buf).digest('hex'),api.DETAILED_TENNIS_SHA);equal(buf.length,7753584);
const admitted = cat.listArenaCharacters('tennisroyal','sport-local-player');
equal(admitted.length, 15);
same(new Set(api.detailedTennisAppearances().map(c => c.id)), new Set(admitted.map(c => c.id)));
equal(cat.listArenaCharacters('tennisroyal','seated').length, 0);
same(api.detailedTennisAppearance(), {id:api.DETAILED_TENNIS_ID,name:'Athletic white tee'});
const parse=async b=>(await new GLTFLoader().parseAsync(b,'')).scene;
const fresh=()=>new Response(buf,{headers:{'Content-Length':String(buf.length)}});
const setup=()=>{const view=new host.Fixture(),root=new T.Group(),model=new T.Group(),rig={model,contact:{at:1}};root.add(model);const actor={root,model,rig,asset:TURI_MODEL_URL};const opponentRoot=new T.Group(),opponentModel=new T.Group(),opponentRig={model:opponentModel,contact:{at:2}};opponentRoot.add(opponentModel);const opponent={root:opponentRoot,model:opponentModel,rig:opponentRig,asset:'/assets/table-tennis/athlete-female.glb'};view.actors=[actor,opponent];return {view,actor,root,model,rig,opponent,opponentRoot,opponentModel,opponentRig}};
const realFetch=globalThis.fetch;let route;globalThis.fetch=(url,o)=>String(url).startsWith('blob:')||String(url?.url).startsWith('blob:')?realFetch(url,o):route(url,o);let fetches=0;route=async(url,o)=>{fetches++;equal(url,api.detailedTennisProfile(api.DETAILED_TENNIS_ID).url);equal(o.credentials,'same-origin');ok(o.signal instanceof AbortSignal);return fresh();};
const f=setup(),{view,actor,root,model,rig}=f;const yes=()=>true,no=()=>false;
equal(await view.selectDetailedLocalAppearance(false,true,false,yes),false);equal(await view.selectDetailedLocalAppearance(true,false,false,yes),false);equal(await view.selectDetailedLocalAppearance(true,true,true,yes),false);equal(await view.selectDetailedLocalAppearance(true,true,false,no),false);equal(fetches,0);equal(view.clearDetailedLocalAppearance(),false);
equal(view.detailedLocalAppearanceAvailability(),'ready');
view.quality='low';equal(view.detailedLocalAppearanceAvailability(),'saver');equal(await view.selectDetailedLocalAppearance(true,true,false,yes),false);view.quality='high';
equal(view.detailedLocalAppearanceAvailability(true),'saver');equal(view.detailedLocalAppearanceAvailability(false),'ready');
const navigatorDescriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
try{Object.defineProperty(globalThis,'navigator',{value:{connection:{saveData:true}},configurable:true});equal(view.detailedLocalAppearanceAvailability(),'saver');equal(await view.selectDetailedLocalAppearance(true,true,false,yes),false);equal(fetches,0);}
finally{if(navigatorDescriptor)Object.defineProperty(globalThis,'navigator',navigatorDescriptor);else delete globalThis.navigator;}
view.seat=1;equal(await view.selectDetailedLocalAppearance(true,true,false,yes),false);view.seat=0;
view.renderer=new host.SoftwareRenderer();equal(view.detailedLocalAppearanceAvailability(),'graphics');equal(await view.selectDetailedLocalAppearance(true,true,false,yes),false);view.renderer={};equal(fetches,0);
const actorBefore=view.actors;view.actors=[];equal(view.detailedLocalAppearanceAvailability(),'loading');equal(await view.selectDetailedLocalAppearance(true,true,false,yes),false);view.actors=actorBefore;equal(view.detailedLocalAppearanceAvailability(),'ready');equal(fetches,0);
const rigBefore=actor.rig;actor.rig=null;equal(view.detailedLocalAppearanceAvailability(),'loading');actor.rig=rigBefore;equal(view.detailedLocalAppearanceAvailability(),'ready');
const pending=view.selectDetailedLocalAppearance(true,true,false,yes);equal(actor.model,model);equal(root.children.length,1);equal(await view.selectDetailedLocalAppearance(true,true,false,yes),false);equal(await pending,true);equal(view.detailedLocalAppearanceAvailability(),'used');equal(fetches,1);equal(root.children.length,1);equal(model.parent,null);equal(actor.asset,api.DETAILED_TENNIS_ID);ok(actor.model!==model);ok(actor.rig.detail);ok(actor.rig.grip);ok(actor.rig.soles.l.length&&actor.rig.soles.r.length);
const candidate=actor.model;let draws=0,triangles=0,bones=0;const geo=new Set(),mat=new Set(),tex=new Set(),skel=new Set();candidate.traverse(o=>{if(o.isBone)bones++;if(o.isSkinnedMesh){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;geo.add(o.geometry);skel.add(o.skeleton);for(const m of Array.isArray(o.material)?o.material:[o.material]){mat.add(m);for(const t of Object.values(m))if(t?.isTexture)tex.add(t);}}});equal(draws,8);equal(triangles,37532);equal(bones,52);let disposed=0;for(const item of [...geo,...mat,...tex])item.addEventListener('dispose',()=>disposed++);let skelDisposed=0;for(const sk of skel){const old=sk.dispose.bind(sk);sk.dispose=()=>{skelDisposed++;old()};}equal(view.clearDetailedLocalAppearance(),true);equal(actor.model,model);equal(actor.rig,rig);equal(actor.asset,TURI_MODEL_URL);equal(rig.contact,undefined);equal(root.children.length,1);equal(candidate.parent,null);equal(disposed,geo.size+mat.size+tex.size);equal(skelDisposed,skel.size);equal(view.clearDetailedLocalAppearance(),true);equal(view.detailedLocalAppearanceAvailability(),'used');equal(await view.selectDetailedLocalAppearance(true,true,false,yes),false);equal(fetches,1);equal(disposed,geo.size+mat.size+tex.size);
// Optional Broadbuild uses its own exact pinned body and precomputed pose.
const broadBuf=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/population/neutral-detail-broadbuild-195a4aac.glb',import.meta.url));
equal(broadBuf.length,7567576);equal(crypto.createHash('sha256').update(broadBuf).digest('hex'),api.BROADBUILD_TENNIS_SHA);
const broad=setup(),broadFresh=()=>new Response(broadBuf,{headers:{'Content-Length':String(broadBuf.length)}});
route=async(url,o)=>{fetches++;equal(url,api.detailedTennisProfile(api.BROADBUILD_TENNIS_ID).url);equal(o.credentials,'same-origin');return broadFresh();};
equal(await broad.view.selectDetailedLocalAppearance(true,true,false,yes,'neutral-detail-sportbob-v2'),false);
equal(broad.view.detailedLocalAppearanceAvailability(),'ready');equal(fetches,1);
const broadPending=broad.view.selectDetailedLocalAppearance(true,true,false,yes,api.BROADBUILD_TENNIS_ID);
equal(await broad.view.selectDetailedLocalAppearance(true,true,false,yes,api.DETAILED_TENNIS_ID),false);equal(broad.actor.model,broad.model);
equal(await broadPending,true);equal(broad.actor.asset,api.BROADBUILD_TENNIS_ID);equal(broad.root.children.length,1);equal(broad.model.parent,null);equal(fetches,2);
let broadJoints=0,broadDraws=0,broadTris=0;broad.actor.model.traverse(o=>{if(o.isBone)broadJoints++;if(o.isSkinnedMesh){broadDraws++;broadTris+=o.geometry.index.count/3;}});equal(broadJoints,52);equal(broadDraws,8);equal(broadTris,34650);ok(broad.actor.rig.grip);
equal(await broad.view.selectDetailedLocalAppearance(true,true,false,yes,api.DETAILED_TENNIS_ID),false);
equal(broad.view.clearDetailedLocalAppearance(),true);equal(broad.actor.model,broad.model);equal(broad.actor.rig,broad.rig);equal(broad.actor.asset,TURI_MODEL_URL);equal(broad.root.children.length,1);equal(fetches,2);
equal(await broad.view.selectDetailedLocalAppearance(true,true,false,yes,api.BROADBUILD_TENNIS_ID),false);
const femaleBuf=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/population/neutral-detail-female-7540d6ed.glb',import.meta.url));
equal(femaleBuf.length,8044904);equal(crypto.createHash('sha256').update(femaleBuf).digest('hex'),api.CASUAL_WOMAN_TENNIS_SHA);
const female=setup();let femaleFetches=0;route=async(url,o)=>{
  femaleFetches++;equal(url,api.detailedTennisProfile(api.CASUAL_WOMAN_TENNIS_ID).url);
  ok(o.signal instanceof AbortSignal);return new Response(femaleBuf);
};
equal(await female.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_WOMAN_TENNIS_ID),true);
function checkFemaleMaterials(candidate){
    const mats=new Map();candidate.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])mats.set(m.name,m);});
    equal(mats.size,8);
    for(const name of ['Human.body','Human.female_casualsuit02','Human.shoes02']){equal(mats.get(name).transparent,false);equal(mats.get(name).depthWrite,true);equal(mats.get(name).alphaTest,0);}
    for(const name of ['Human.low-poly','Human.teeth_base']){equal(mats.get(name).transparent,false);equal(mats.get(name).depthWrite,true);equal(mats.get(name).alphaTest,.5);}
    for(const name of ['Human.eyebrow001','Human.eyelashes01','Human.ponytail01'])equal(mats.get(name).transparent,true);
}
checkFemaleMaterials(female.actor.model);
equal(female.actor.asset,api.CASUAL_WOMAN_TENNIS_ID);equal(female.root.children.length,1);equal(female.model.parent,null);ok(female.actor.rig.grip);
equal(await female.view.selectDetailedLocalAppearance(true,true,false,yes,api.BROADBUILD_TENNIS_ID),false);
equal(female.view.clearDetailedLocalAppearance(),true);equal(female.actor.model,female.model);equal(female.actor.rig,female.rig);equal(female.actor.asset,TURI_MODEL_URL);
equal(female.root.children.length,1);equal(femaleFetches,1);equal(await female.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_WOMAN_TENNIS_ID),false);
const freshFemale=setup();equal(await freshFemale.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_WOMAN_TENNIS_ID),true);equal(femaleFetches,2);freshFemale.view.clearDetailedLocalAppearance();
const femaleMismatch=setup();route=async()=>new Response(broadBuf);
equal(await femaleMismatch.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_WOMAN_TENNIS_ID),false);equal(femaleMismatch.actor.model,femaleMismatch.model);equal(femaleMismatch.root.children.length,1);
const broadMismatch=setup();route=async()=>new Response(buf);
equal(await broadMismatch.view.selectDetailedLocalAppearance(true,true,false,yes,api.BROADBUILD_TENNIS_ID),false);equal(broadMismatch.actor.model,broadMismatch.model);equal(broadMismatch.root.children.length,1);
const wrong=setup(),bad=Buffer.from(buf);bad[99]^=1;route=async()=>new Response(bad);equal(await wrong.view.selectDetailedLocalAppearance(true,true,false,yes),false);equal(wrong.actor.model,wrong.model);equal(wrong.root.children.length,1);
const stale=setup();let releaseFetch;route=()=>new Promise(r=>releaseFetch=r);const stalePending=stale.view.selectDetailedLocalAppearance(true,true,false,yes);equal(stale.view.clearDetailedLocalAppearance(),true);releaseFetch(fresh());equal(await stalePending,false);equal(stale.actor.model,stale.model);equal(stale.root.children.length,1);
const staleScope=setup();let allowed=true,releaseScope;route=()=>new Promise(r=>releaseScope=r);const promise=staleScope.view.selectDetailedLocalAppearance(true,true,false,()=>allowed);allowed=false;releaseScope(fresh());equal(await promise,false);equal(staleScope.actor.model,staleScope.model);equal(staleScope.root.children.length,1);
let parsed=0,discarded=0;const malformed=api.createDetailedTennisLoader({fetcher:async()=>fresh(),parse:async()=>{parsed++;return new T.Group()},discard:()=>discarded++});equal(await malformed.load({manualOptIn:true,solo:true,saver:false}),null);equal(parsed,1);equal(discarded,1);
let releaseParse,enterParse;const parsing=new Promise(r=>enterParse=r);const late=api.createDetailedTennisLoader({fetcher:async()=>fresh(),parse:()=>{enterParse();return new Promise(r=>releaseParse=r)},discard:()=>discarded++});const latePending=late.load({manualOptIn:true,solo:true,saver:false});await parsing;late.cancel();releaseParse(await parse(bytes));equal(await latePending,null);equal(discarded,2);
const size=api.createDetailedTennisLoader({fetcher:async()=>new Response(buf,{headers:{'Content-Length':'10'}}),parse:async()=>{throw Error('must not parse')},discard:()=>{throw Error('must not discard')}});equal(await size.load({manualOptIn:true,solo:true,saver:false}),null);

// Every visually admitted opponent source can occupy the AI seat, with Turi
// never detached, and still consumes the original one-source court budget.
for (const {id, url} of admitted) {
  const source = fs.readFileSync(new URL('../webapp/public' + url, import.meta.url));
  const player = setup();
  route = async requested => {
    equal(requested, url);
    return new Response(source);
  };
  equal(await player.view.selectDetailedLocalAppearance(true,true,false,yes,id,'player'), true, id);
  equal(player.actor.asset, id);
  ok(player.actor.rig.grip && player.actor.rig.boots);
  equal(player.opponent.model, player.opponentModel);
  // The POV index and material may change, but the model, loaded buffers,
  // grip vertices and bone palette stay shared. Recheck each exact GLB.
  const surfaces=[];
  player.actor.model.traverse(mesh=>{
    if(mesh.isMesh) surfaces.push({mesh,geometry:mesh.geometry,material:mesh.material,visible:mesh.visible});
  });
  const byName = new Map(surfaces.map(({ material }) => [material.name, material]));
  equal(byName.get('Human.body').roughness, .62);
  equal(byName.get('Human.low-poly').depthWrite, true);
  equal(byName.get('Human.teeth_base').alphaTest, .5);
  equal(byName.get('Human.eyelashes01').transparent, true);
  player.actor.arms.show(true);
  let held=0, seam=0, expectedDisposals=0, disposedParts=0;
  for(const {mesh,geometry,material} of surfaces) {
    if(!mesh.visible) continue;
    const cut=mesh.geometry;
    equal(cut.attributes.position,geometry.attributes.position);
    equal(cut.morphAttributes,geometry.morphAttributes);
    equal(mesh.material.map,material.map);
    const {skinWeight,skinIndex,sleeveEnd}=cut.attributes;
    const hands=mesh.skeleton.bones.map(b=>/Hand/.test(b.name));
    const points=new Set(cut.index.array);
    for(const i of points) {
      let weight=0;
      for(let j=0;j<4;j++) if(hands[skinIndex.getComponent(i,j)]) weight+=skinWeight.getComponent(i,j);
      if(weight>.5) {
        assert.equal(sleeveEnd.getX(i),0,id+' hand grip');
        held++;
      }
    }
    const all=geometry.index;
    for(let j=0;j<all.count;j+=3) {
      const ids=[all.getX(j),all.getX(j+1),all.getX(j+2)];
      if(ids.every(i=>points.has(i)))continue;
      for(const i of ids) if(points.has(i)){
        assert.equal(sleeveEnd.getX(i),1,id+' open seam');
        seam++;
      }
    }
    for(const resource of [cut,mesh.material]){
      resource.addEventListener('dispose',()=>disposedParts++);
      expectedDisposals++;
    }
  }
  ok(held>0 && seam>0, id);
  player.actor.arms.show(false);
  for(const {mesh,geometry,material,visible} of surfaces) {
    equal(mesh.geometry,geometry);equal(mesh.material,material);equal(mesh.visible,visible);
  }
  player.actor.arms.show(true);
  equal(player.view.clearDetailedLocalAppearance(), true);
  equal(disposedParts,expectedDisposals);
  equal(player.actor.arms,undefined);
  equal(player.actor.model, player.model);
  equal(player.actor.asset, TURI_MODEL_URL);
  const f=setup();let requests=0;
  route=async(url,o)=>{requests++;equal(url,api.detailedTennisProfile(id).url);ok(o.signal instanceof AbortSignal);return new Response(source);};
  equal(f.view.detailedLocalAppearanceAvailability(false,'opponent'),'ready');
  equal(await f.view.selectDetailedLocalAppearance(false,true,false,yes,id,'opponent'),false);
  equal(await f.view.selectDetailedLocalAppearance(true,false,false,yes,id,'opponent'),false);
  equal(await f.view.selectDetailedLocalAppearance(true,true,true,yes,id,'opponent'),false);
  equal(await f.view.selectDetailedLocalAppearance(true,true,false,no,id,'opponent'),false);
  f.opponent.rig=null;
  equal(f.view.detailedLocalAppearanceAvailability(false,'opponent'),'loading');
  equal(await f.view.selectDetailedLocalAppearance(true,true,false,yes,id,'opponent'),false);
  f.opponent.rig=f.opponentRig;
  equal(requests,0);
  const pending=f.view.selectDetailedLocalAppearance(true,true,false,yes,id,'opponent');
  equal(f.view.detailedLocalAppearanceAvailability(),'used');
  equal(await f.view.selectDetailedLocalAppearance(true,true,false,yes,id,'player'),false);
  equal(f.actor.model,f.model);equal(f.opponent.model,f.opponentModel);
  equal(await pending,true);
  equal(f.actor.model,f.model);equal(f.actor.rig,f.rig);equal(f.actor.asset,TURI_MODEL_URL);
  equal(f.root.children.length,1);equal(f.opponentRoot.children.length,1);
  equal(f.opponentModel.parent,null);equal(f.opponent.asset,id);ok(f.opponent.rig.grip);
  const candidate=f.opponent.model;
  if(id===api.CASUAL_WOMAN_TENNIS_ID){
    checkFemaleMaterials(candidate);
  }
  equal(f.view.clearDetailedLocalAppearance(),true);equal(candidate.parent,null);
  equal(f.opponent.model,f.opponentModel);equal(f.opponent.rig,f.opponentRig);equal(f.opponent.asset,'/assets/table-tennis/athlete-female.glb');
  equal(f.opponentRoot.children.length,1);equal(f.actor.model,f.model);equal(f.rig.contact.at,1);
  equal(await f.view.selectDetailedLocalAppearance(true,true,false,yes,id),false);equal(requests,1);
}
const casualBuf=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/population/neutral-detail-male-ab894360.glb',import.meta.url));
equal(casualBuf.length,7974196);equal(crypto.createHash('sha256').update(casualBuf).digest('hex'),api.CASUAL_CITIZEN_TENNIS_SHA);
const casual=setup();let casualFetch=0;route=async()=>{casualFetch++;return new Response(casualBuf);};
const casualPlayer=setup();
equal(await casualPlayer.view.selectDetailedLocalAppearance(false,true,false,yes,api.CASUAL_CITIZEN_TENNIS_ID,'player'),false);
equal(await casualPlayer.view.selectDetailedLocalAppearance(true,false,false,yes,api.CASUAL_CITIZEN_TENNIS_ID,'player'),false);
equal(await casualPlayer.view.selectDetailedLocalAppearance(true,true,true,yes,api.CASUAL_CITIZEN_TENNIS_ID,'player'),false);
equal(casualFetch,0);
equal(await casualPlayer.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_CITIZEN_TENNIS_ID,'player'),true);
equal(casualPlayer.actor.asset,api.CASUAL_CITIZEN_TENNIS_ID);equal(casualPlayer.model.parent,null);equal(casualPlayer.root.children.length,1);equal(casualPlayer.opponent.model,casualPlayer.opponentModel);equal(casualPlayer.opponent.asset,'/assets/table-tennis/athlete-female.glb');
equal(await casualPlayer.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_CITIZEN_TENNIS_ID,'opponent'),false);equal(casualFetch,1);
equal(casualPlayer.view.clearDetailedLocalAppearance(),true);equal(casualPlayer.actor.model,casualPlayer.model);equal(casualPlayer.actor.rig,casualPlayer.rig);equal(casualPlayer.actor.asset,TURI_MODEL_URL);equal(casualPlayer.root.children.length,1);
equal(await casualPlayer.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_CITIZEN_TENNIS_ID,'player'),false);equal(casualFetch,1);
casualFetch=0;
equal(await casual.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_CITIZEN_TENNIS_ID,'opponent'),true);equal(casual.opponent.asset,api.CASUAL_CITIZEN_TENNIS_ID);equal(casual.actor.model,casual.model);equal(casual.opponentRoot.children.length,1);equal(casualFetch,1);equal(casual.view.clearDetailedLocalAppearance(),true);equal(casual.opponent.model,casual.opponentModel);equal(await casual.view.selectDetailedLocalAppearance(true,true,false,yes,api.CASUAL_CITIZEN_TENNIS_ID,'opponent'),false);
equal(api.detailedTennisOpponentAppearances().length, 15);
same(api.detailedTennisAppearances().map(c=>c.id),api.detailedTennisOpponentAppearances().map(c=>c.id));
const staleOpponent=setup();let releaseOpponent;route=()=>new Promise(r=>releaseOpponent=r);
const waitingOpponent=staleOpponent.view.selectDetailedLocalAppearance(true,true,false,yes,api.DETAILED_TENNIS_ID,'opponent');
equal(staleOpponent.view.clearDetailedLocalAppearance(),true);releaseOpponent(fresh());equal(await waitingOpponent,false);
equal(staleOpponent.actor.model,staleOpponent.model);equal(staleOpponent.opponent.model,staleOpponent.opponentModel);


  }finally{globalThis.fetch=savedFetch;}
});
test('scope and visibility gates never persist or weaken gameplay',()=>{
  assert.match(game,/\['quick','set','full'\]\.includes\(modeRef\.current\)&&frame\.current\.config\.ai&&!frame\.current\.drill/);
  assert.match(game,/running\.current&&pausedRef\.current&&!roomRef\.current&&!practice\.current&&!playback\.current/);
  assert.match(game,/if\(!next&&detailStatus==='loading'\)resetDetailedAppearance\(\)/);
  assert.match(game,/const reset = \(\) => \{\s*resetDetailedAppearance\(\)/);
  assert.match(game,/const openRoom = async \(join: boolean\) => \{\s*resetDetailedAppearance\(\)/);
  assert.match(game,/detailEpoch\.current\+\+;\s*view\.dispose\(\)/);
  assert.match(render,/if\(quality==='low'\)this\.clearDetailedLocalAppearance\(\)/);
  assert.match(render,/setLocalSeat\(seat: Seat\) \{\s*if \(seat === this\.seat\) return;\s*this\.clearDetailedLocalAppearance\(\)/);
  assert.match(render,/dispose\(\) \{\s*this\.disposed = true;\s*this\.syncHardSurroundDetail\(\);\s*this\.clearDetailedLocalAppearance\(\)/);
  assert.match(game,/view\.detailedLocalAppearanceAvailability\(eco,target\)!=='ready'/);
  assert.match(game,/const canSwapPlayer=isPlayer&&!!automaticOpponent&&detailStatus==='selected'&&detailTarget==='opponent'&&!eco/);
  assert.match(game,/disabled=\{!canSwapPlayer&&\(detailStatus!=='default'\|\|availability!=='ready'\)\}/);
  assert.match(game,/availability==='graphics'\?'Detailed players require WebGL\.'/);
  assert.match(game,/AI opponent appearance/);
  assert.match(game,/opponentDetailedOptions=detailedTennisOpponentAppearances\(\);/);
  assert.match(render,/if\(id===CASUAL_WOMAN_TENNIS_ID&&!correctCasualWomanDepth\(model\)/);
  assert.match(game,/Restore default opponent/);
  assert.match(game,/view\.onDetailedAppearanceReadinessChange=refreshOverlay/);
  assert.match(game,/view\.onDetailedAppearanceReadinessChange=undefined/);
  assert.match(render,/if\(previousQuality!==quality\)this\.onDetailedAppearanceReadinessChange\?\.\(\)/);
  assert.match(render,/actor\.model = model;\s*this\.onDetailedAppearanceReadinessChange\?\.\(\)/);
  assert.doesNotMatch(game,/localStorage\.[^(]*\(.*detail/i);
});