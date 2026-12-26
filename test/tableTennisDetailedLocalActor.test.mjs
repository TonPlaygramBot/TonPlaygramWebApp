import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createDetailedLocalLoader,detailedLocalAppearance,DETAILED_TT_ID,DETAILED_TT_SHA,CASUAL_WOMAN_TT_ID,BROADBUILD_TT_ID,BROADBUILD_TT_SHA,CASUAL_CITIZEN_TT_ID,CASUAL_CITIZEN_TT_SHA,detailedTTProfile,detailedLocalAppearances,isDetailedTTId,correctCasualWomanDepth} from '../webapp/src/games/tabletennis/detailedLocalActor.mjs';
import {listArenaCharacters} from '../webapp/src/config/arenaCivilianCharacters.mjs';
const chosen=listArenaCharacters('tabletennisroyal','sport-local-player');
const asset=chosen.find(c=>c.id===DETAILED_TT_ID);
const opts={manualOptIn:true,solo:true,saver:false};
test('only four exact local sport receipts; no online or career admission',()=>{
  assert.equal(chosen.length,4);assert.deepEqual(detailedLocalAppearances().map(c=>c.id),[DETAILED_TT_ID,CASUAL_WOMAN_TT_ID,BROADBUILD_TT_ID,CASUAL_CITIZEN_TT_ID]);
  assert.equal(asset.sha256,DETAILED_TT_SHA);
  assert.equal(detailedLocalAppearance().id,DETAILED_TT_ID);
  assert.equal(listArenaCharacters('tabletennisroyal','sport-remote-player').length,0);
  assert.equal(listArenaCharacters('tabletennisroyal','sport-career-player').length,0);
});
function setup(cfg={}){
  const count={request:0,fetch:0,verify:0,claim:0,parse:0,discard:0,close:0,cancelRead:0};
  const reservation={
    request(id,o){count.request++;assert.equal(id,asset.id);assert.deepEqual(o,{manualHigh:true,solo:true,batterySaver:false});return cfg.receipt===undefined?asset:cfg.receipt},
    async verifyBytes(buf){count.verify++;assert.equal(buf.byteLength,asset.bytes);return cfg.verify!==false},
    claim(model,actor){count.claim++;assert.equal(actor,'tabletennis-local');return cfg.claim!==false},
    close(){count.close++}
  };
  const response=(len=asset.bytes,declared=String(len))=>{let read=0;return {ok:cfg.ok!==false,headers:{get:n=>n==='Content-Length'?declared:null},body:{cancel:async()=>{count.cancelRead++},getReader(){return {read:async()=>read++?{done:true}:{done:false,value:new Uint8Array(len)},cancel:async()=>{count.cancelRead++},releaseLock(){}}}}}};
  const loader=createDetailedLocalLoader({reservation,fetcher:async(url,o)=>{count.fetch++;assert.equal(url,asset.url);assert.equal(o.credentials,'same-origin');return response(cfg.len,cfg.declared)},parse:async()=>{count.parse++;if(cfg.waitParse)await cfg.waitParse;return {model:true}},discard:()=>count.discard++});
  return {count,loader};
}
test('no load without explicit opt-in, local AI or when saver',async()=>{
  for(let o of [{...opts,manualOptIn:false},{...opts,solo:false},{...opts,saver:true}]){
    const {loader,count}=setup();assert.equal(await loader.load(o),null);assert.equal(count.fetch,0);assert.equal(count.request,0);loader.cancel();
  }
});
for(let [name,cfg,expect] of [['wrong receipt',{receipt:{...asset,sha256:'bad'}},{fetch:0,parse:0}],['header mismatch',{len:asset.bytes-1},{fetch:1,parse:0}],['short',{len:asset.bytes-1,declared:null},{fetch:1,parse:0}],['oversize',{len:asset.bytes+1,declared:null},{fetch:1,parse:0}],['sha fail',{verify:false},{fetch:1,parse:0}],['rig fail',{claim:false},{fetch:1,parse:1,discard:1}],['http fail',{ok:false},{fetch:1,parse:0}]]){
  test(name+' holds fallback and cannot retry',async()=>{
    const {loader,count}=setup(cfg);assert.equal(await loader.load(opts),null);for(const [k,v] of Object.entries(expect))assert.equal(count[k],v);assert.equal(await loader.load(opts),null);assert.equal(count.fetch,expect.fetch);
  });
}
test('success consumes one source and one actor',async()=>{
  const {loader,count}=setup();assert.deepEqual(await loader.load(opts),{model:true});assert.equal(count.claim,1);assert.equal(await loader.load(opts),null);assert.equal(count.fetch,1);loader.cancel();
});
test('cancelled pending parse discarded, cannot claim or duplicate',async()=>{
  let release;const waitParse=new Promise(resolve=>release=resolve),{loader,count}=setup({waitParse});
  const pending=loader.load(opts);while(count.parse===0)await Promise.resolve();assert.equal(loader.pending(),true);assert.equal(await loader.load(opts),null);assert.equal(count.fetch,1);
  loader.cancel();release();assert.equal(await pending,null);assert.equal(count.discard,1);assert.equal(count.claim,0);
});
test('real exact 7.75 MB GLB receipt and imported rig verified before actor',async()=>{
  const source=await fs.readFile(new URL('../webapp/public'+asset.url,import.meta.url));
  globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});globalThis.ProgressEvent??=class{};
  const {GLTFLoader}=await import('../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  const loader=createDetailedLocalLoader({fetcher:async()=>new Response(source,{headers:{'Content-Length':String(source.length)}}),parse:async buf=>(await new GLTFLoader().parseAsync(buf,'')).scene,discard:()=>{}});
  const model=await loader.load(opts);assert.ok(model);let morphs=0,bones=0;model.traverse(o=>{if(o.isBone)bones++;if(o.isSkinnedMesh)morphs+=o.morphTargetInfluences?.filter(x=>x!==0).length??0;});
  assert.equal(bones,52);assert.equal(morphs,14);assert.equal(await loader.load(opts),null);loader.cancel();
});
test('host scope: no persistence of detailed ID, local only and old materials skipped',async()=>{
  const r=await fs.readFile(new URL('../webapp/src/games/tabletennis/render.ts',import.meta.url),'utf8');
  const g=await fs.readFile(new URL('../webapp/src/games/tabletennis/Game.tsx',import.meta.url),'utf8');
  const lobby=await fs.readFile(new URL('../webapp/src/pages/Games/TableTennisRoyalLobby.jsx',import.meta.url),'utf8');
  const route=await fs.readFile(new URL('../webapp/src/pages/Games/TableTennisRoyal.jsx',import.meta.url),'utf8');
  assert.match(r,/isDetailedTTId\(requested\) && n === detailedSeat && wanted/);
  assert.match(r,/this\.renderer instanceof THREE\.WebGLRenderer && !dataSaverEnabled\(\)/);
  assert.match(r,/id===CASUAL_WOMAN_TT_ID&&!correctCasualWomanDepth\(model\)/);
  assert.match(r,/bindHuman\(model, true, profile\.fit, id === CASUAL_WOMAN_TT_ID, opponentServeFit\)/);
  assert.match(g,/launch\?\.mode === 'ai' && !launch\.returns/);
  assert.match(g,/!room\.current && modeRef\.current === 'ai' && seat === 0/);
  assert.match(g,/setCharacter\(id\);\s*return; \/\/ never persist this session-only opt-in/);
  assert.doesNotMatch(lobby,/DETAILED_TT_ID|neutral-detail-athletic/);
  assert.doesNotMatch(route,/DETAILED_TT_ID|neutral-detail-athletic/);
});


test('detail selector checks renderer before consuming the one appearance attempt',async()=>{
  const r=await fs.readFile(new URL('../webapp/src/games/tabletennis/render.ts',import.meta.url),'utf8');
  const g=await fs.readFile(new URL('../webapp/src/games/tabletennis/Game.tsx',import.meta.url),'utf8');
  const begin=r.indexOf('  canOfferDetailedLocalAppearance() {'),end=r.indexOf('\n  }',begin)+4;
  assert.ok(begin>=0&&end>begin);
  // Execute the exact production predicate with controlled renderer capabilities.
  class WebGLRenderer {}
  class SoftwareRenderer {}
  let saver=false;
  const Fixture=new Function('THREE','dataSaverEnabled','return class Fixture{'+r.slice(begin,end)+'}')({WebGLRenderer},()=>saver);
  const host=new Fixture();
  host.dead=false;host.renderer=new SoftwareRenderer();
  assert.equal(host.canOfferDetailedLocalAppearance(),false);
  host.renderer=new WebGLRenderer();
  assert.equal(host.canOfferDetailedLocalAppearance(),true);
  saver=true;assert.equal(host.canOfferDetailedLocalAppearance(),false);
  saver=false;host.dead=true;assert.equal(host.canOfferDetailedLocalAppearance(),false);
  host.dead=false;assert.equal(host.canOfferDetailedLocalAppearance(),true);
  const choiceStart=g.indexOf('if(isDetailedTTId(id)) {');
  const choiceEnd=g.indexOf('setCharacter(id);\n                      if (!inline)',choiceStart);
  assert.ok(choiceStart>=0&&choiceEnd>choiceStart);
  const choose=new Function('automaticOpponent','id','isDetailedTTId','detailedOptions','detailedAttempted','online','modeRef','renderer','setDetailedAttempted','setCharacter',g.slice(choiceStart,choiceEnd));
  let attempts=0,choices=0;
  const run=(view,attempted=false,online=false,mode='ai',option=[{id:DETAILED_TT_ID},{id:CASUAL_WOMAN_TT_ID}],id=DETAILED_TT_ID)=>choose(false,id,isDetailedTTId,option,attempted,online,{current:mode},{current:view},()=>attempts++,()=>choices++);
  run(null);assert.equal(attempts,0);
  host.renderer=new SoftwareRenderer();run(host);assert.equal(attempts,0);
  host.renderer=new WebGLRenderer();saver=true;run(host);assert.equal(attempts,0);
  saver=false;run(host,true);run(host,false,true);run(host,false,false,'career');run(host,false,false,'ai',[]);assert.equal(attempts,0);assert.equal(choices,0);
  run(host);assert.equal(attempts,1);assert.equal(choices,1);
  run(host,true);assert.equal(attempts,1);assert.equal(choices,1);
  for(const id of [CASUAL_WOMAN_TT_ID,BROADBUILD_TT_ID,CASUAL_CITIZEN_TT_ID]){
    const before=attempts;
    run(host,false,true,'ai',[{id}],id);
    run(host,true,false,'ai',[{id}],id);
    run(host,false,false,'career',[{id}],id);
    run(host,false,false,'ai',[],id);
    assert.equal(attempts,before);assert.equal(choices,before);
    run(host,false,false,'ai',[{id}],id);
    assert.equal(attempts,before+1);assert.equal(choices,before+1);
  }
  assert.match(g,/detailedOptions\.filter\(c=>!detailedAttempted \|\| c\.id===character \|\| !!automaticOpponent\)/);
  assert.match(g,/const detailedReady = renderer\.current\?\.canOfferDetailedLocalAppearance\(\) === true/);
  assert.match(g,/disabled=\{isDetailedTTId\(c\.id\) && \(!detailedReady \|\| autoSwitching\)\}/);
  assert.match(g,/' · High detail unavailable'/);
  assert.match(g,/aria-label="AI opponent"/);
  const opStart=g.indexOf("if(e.target.value==='default'){setDetailedOpponent('');return;}");
  const opEnd=g.indexOf('                    }}>',opStart);
  assert.ok(opStart>=0&&opEnd>opStart);
  const chooseOpponent=new Function('e','detailedOptions','detailedAttempted','detailedReady','renderer','setDetailedAttempted','setDetailedOpponent',g.slice(opStart,opEnd));
  let restored='',attemptsOpponent=0;
  const op=(id,used=false,ready=true,view=host)=>chooseOpponent({target:{value:id}},[{id:DETAILED_TT_ID},{id:CASUAL_WOMAN_TT_ID},{id:BROADBUILD_TT_ID},{id:CASUAL_CITIZEN_TT_ID}],used,ready,{current:view},()=>attemptsOpponent++,id=>restored=id);
  op('unknown');op(DETAILED_TT_ID,true);op(CASUAL_WOMAN_TT_ID,false,false);op(DETAILED_TT_ID,false,true,null);
  assert.equal(attemptsOpponent,0);op(DETAILED_TT_ID);assert.equal(restored,DETAILED_TT_ID);op('default',true);assert.equal(restored,'');
  op(CASUAL_WOMAN_TT_ID);assert.equal(restored,CASUAL_WOMAN_TT_ID);op(BROADBUILD_TT_ID);assert.equal(restored,BROADBUILD_TT_ID);op(CASUAL_CITIZEN_TT_ID);assert.equal(restored,CASUAL_CITIZEN_TT_ID);assert.equal(attemptsOpponent,4);
  assert.match(g,/detailedOptions\.map\(c=><option key=\{c\.id\}/);
  assert.match(r,/isDetailedTTId\(characters\[0\]\) \? 0 : isDetailedTTId\(characters\[1\]\) \? 1 : -1/);
  assert.match(r,/const wanted = detailedLocal && detailedSeat >= 0 && this\.canOfferDetailedLocalAppearance\(\)/);
  assert.match(r,/if \(!wanted && this\.detailedWanted\) this\.detailedLoader\?\.cancel\(\)/);
  assert.match(r,/if \(detailedSeat >= 0 && detailedLocal && !wanted\) onDetailedUnavailable\?\.\(\)/);
});

test('female exact GLB admitted once with the existing reservation and invalid IDs never fetch',async()=>{
 const female=chosen.find(c=>c.id===CASUAL_WOMAN_TT_ID);
 const source=await fs.readFile(new URL('../webapp/public'+female.url,import.meta.url));
 globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});globalThis.ProgressEvent??=class{};
 const {GLTFLoader}=await import('../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
 let fetches=0;
 const loader=createDetailedLocalLoader({fetcher:async(url)=>{fetches++;assert.equal(url,female.url);return new Response(source,{headers:{'Content-Length':String(source.length)}})},parse:async buf=>(await new GLTFLoader().parseAsync(buf,'')).scene,discard:()=>{}});
 assert.equal(await loader.load({...opts,id:'unknown'}),null);
 assert.equal(fetches,0);
 const model=await loader.load({...opts,id:CASUAL_WOMAN_TT_ID});assert.ok(model);
 const mats=new Map();const meshes=[];model.traverse(o=>{if(o.isMesh){meshes.push([o,o.geometry,o.skeleton,o.morphTargetInfluences?.slice()]);for(const m of Array.isArray(o.material)?o.material:[o.material])mats.set(m.name,{m,map:m.map,normal:m.normalMap,side:m.side,opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite,alpha:m.alphaTest});}});
 assert.equal(mats.size,8);assert.ok([...mats.values()].every(x=>x.transparent&&x.map));
 assert.equal(correctCasualWomanDepth(model),true);
 const opaque=['Human.body','Human.female_casualsuit02','Human.shoes02'],mask=['Human.low-poly','Human.teeth_base'];
 for(const [name,previous] of mats){const {m}=previous;assert.equal(m.map,previous.map);assert.equal(m.normalMap,previous.normal);assert.equal(m.side,previous.side);assert.equal(m.opacity,previous.opacity);
   if(opaque.includes(name)||mask.includes(name)){assert.equal(m.transparent,false);assert.equal(m.depthWrite,true);assert.equal(m.alphaTest,mask.includes(name)?.5:0);}
   else{assert.equal(m.transparent,previous.transparent);assert.equal(m.depthWrite,previous.depthWrite);assert.equal(m.alphaTest,previous.alpha);}
 }
 for(const [o,g,sk,morph] of meshes){assert.equal(o.geometry,g);assert.equal(o.skeleton,sk);assert.deepEqual(o.morphTargetInfluences,morph);}
 assert.equal(correctCasualWomanDepth(model),false); // changed receipt cannot apply twice

 assert.equal(await loader.load({...opts,id:DETAILED_TT_ID}),null);
 assert.equal(fetches,1);loader.cancel();
});

test('Broadbuild exact GLB opponent receipt shares and consumes the existing local source budget',async()=>{
 const broad=chosen.find(c=>c.id===BROADBUILD_TT_ID);assert.equal(broad.sha256,BROADBUILD_TT_SHA);
 const profile=detailedTTProfile(BROADBUILD_TT_ID);assert.equal(profile.bytes,7567576);assert.equal(profile.sha256,BROADBUILD_TT_SHA);
 const source=await fs.readFile(new URL('../webapp/public'+broad.url,import.meta.url));
 globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});globalThis.ProgressEvent??=class{};
 const {GLTFLoader}=await import('../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
 let fetches=0;const loader=createDetailedLocalLoader({fetcher:async url=>{fetches++;assert.equal(url,broad.url);return new Response(source,{headers:{'Content-Length':String(source.length)}})},parse:async bytes=>(await new GLTFLoader().parseAsync(bytes,'')).scene,discard:()=>{}});
 assert.equal(await loader.load({...opts,solo:false,id:BROADBUILD_TT_ID}),null);
 assert.ok(await loader.load({...opts,id:BROADBUILD_TT_ID}));assert.equal(fetches,1);
 assert.equal(await loader.load({...opts,id:DETAILED_TT_ID}),null);assert.equal(fetches,1);loader.cancel();
});

test('Casual citizen exact GLB opponent receipt shares and consumes the existing local source budget',async()=>{
 const broad=chosen.find(c=>c.id===CASUAL_CITIZEN_TT_ID);assert.equal(broad.sha256,CASUAL_CITIZEN_TT_SHA);
 const profile=detailedTTProfile(CASUAL_CITIZEN_TT_ID);assert.equal(profile.bytes,7974196);assert.equal(profile.sha256,CASUAL_CITIZEN_TT_SHA);
 const source=await fs.readFile(new URL('../webapp/public'+broad.url,import.meta.url));
 globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});globalThis.ProgressEvent??=class{};
 const {GLTFLoader}=await import('../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
 let fetches=0;const loader=createDetailedLocalLoader({fetcher:async url=>{fetches++;assert.equal(url,broad.url);return new Response(source,{headers:{'Content-Length':String(source.length)}})},parse:async bytes=>(await new GLTFLoader().parseAsync(bytes,'')).scene,discard:()=>{}});
 assert.equal(await loader.load({...opts,solo:false,id:CASUAL_CITIZEN_TT_ID}),null);
 assert.ok(await loader.load({...opts,id:CASUAL_CITIZEN_TT_ID}));assert.equal(fetches,1);
 assert.equal(await loader.load({...opts,id:DETAILED_TT_ID}),null);assert.equal(fetches,1);loader.cancel();
});
