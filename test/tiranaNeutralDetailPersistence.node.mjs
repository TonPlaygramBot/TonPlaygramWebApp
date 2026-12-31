import {CAREER_FRAME_RATE_KEY,careerTargetFps,readCareerTargetFps} from '../webapp/src/games/tiranastreets-november/street-career/careerFrameBenchmark.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {NEUTRAL_DETAIL_PROFILES,NeutralDetailReservation} from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
const root=new URL('../webapp/',import.meta.url);
const req=createRequire(fileURLToPath(new URL('package.json',root)));
const esbuild=req('./node_modules/esbuild');
const dir=new URL('src/games/tiranastreets-november/street-career/',root);
const read=p=>fs.readFileSync(new URL(p,dir),'utf8');
const settingsCode=esbuild.buildSync({entryPoints:[fileURLToPath(new URL('settings.ts',dir))],bundle:true,format:'esm',write:false}).outputFiles[0].text;
const {loadSettings,DEFAULT_SETTINGS}=await import('data:text/javascript;base64,'+Buffer.from(settingsCode).toString('base64'));
const key='tirana-streets:street-settings:v1';
const all=NEUTRAL_DETAIL_PROFILES;
const runtime=read('StreetCareerRuntime.ts'),humans=read('SharedHumans.ts'),game=read('StreetCareerGame.tsx');
const method=(source,name,end)=>source.slice(source.indexOf(name),source.indexOf(end,source.indexOf(name)));
const setterCode=esbuild.transformSync('class Host { '+method(humans,'  setNeutralDetailPreference(','  get neutralDetailStatus()')+' }',{loader:'ts'}).code;
const Host=new Function(setterCode+';return Host;')();
const settingsMethod=esbuild.transformSync('class Runtime { '+method(runtime,'  setSettings(patch:','  receivePack(')+' }',{loader:'ts'}).code;
const Runtime=new Function('loadSettings','CAREER_FRAME_RATE_KEY','careerTargetFps',settingsMethod+';return Runtime;')(loadSettings,CAREER_FRAME_RATE_KEY,careerTargetFps);
function host(scope=true){
 const h=new Host();h.neutralDetailReservation=new NeutralDetailReservation();h.neutralSoloScope=scope;return h;
}
function storage(value){return {raw:JSON.stringify(value),careerTarget:null,getItem(k){return k===key?this.raw:k===CAREER_FRAME_RATE_KEY?this.careerTarget:null},setItem(k,v){if(k===CAREER_FRAME_RATE_KEY)this.careerTarget=v;else {assert.equal(k,key);this.raw=v}}}}
function runtimeMock(s,h,storyPreview=false,royalePreview=false){
 const r=new Runtime();
 Object.assign(r,{paused:false,storyPreview,royalePreview,storage:s,settings:loadSettings(s),renderer:{humans:h,setQuality(){},stopGpuTiming(){},suspendCareerBenchmark(){}},simulation:{body:{},settings:{}},audio:{},emit(){}});
 return r;
}
test('allowlisted explicit preference survives an already-High fresh visit; unknown and auto remain null',()=>{
 for(const profile of all){
  const s=storage({quality:'high',neutralDetailPreference:profile.identity});
  assert.equal(loadSettings(s).quality,'high');
  assert.equal(loadSettings(s).neutralDetailPreference,profile.identity);
  const h=host();h.setNeutralDetailPreference(loadSettings(s).neutralDetailPreference);
  assert.equal(h.neutralDetailReservation.selectedProfile(),null);
  assert.equal(h.neutralDetailReservation.selectProfile(false,1),null);
  assert.equal(h.neutralDetailReservation.selectProfile(true,undefined),null);
  assert.equal(h.neutralDetailReservation.selectProfile(true,1)?.identity,profile.identity);
 }
 for(const bad of [undefined,null,'',false,17,{},[], 'stale-profile','/assets/test.glb']){
  assert.equal(loadSettings(storage({quality:'high',neutralDetailPreference:bad})).neutralDetailPreference,null);
 }
 assert.equal(loadSettings({getItem(){throw Error('unavailable')}}).neutralDetailPreference,null);
 assert.equal(DEFAULT_SETTINGS.neutralDetailPreference,null);
 const boot=runtime.indexOf('this.renderer.humans.setNeutralDetailPreference(this.settings.neutralDetailPreference)');
 assert(boot>runtime.indexOf('this.settings = loadSettings(storage)')&&boot<runtime.indexOf('this.renderer.setQuality(this.settings.quality)'));
});
test('actual settings setter saves next-visit choice without altering pinned actor; reset restores auto',()=>{
 const s=storage({quality:'high'}),h=host(),r=runtimeMock(s,h);
 const current=h.neutralDetailReservation.selectProfile(true,0);
 const next=all[4].identity;
 assert.equal(r.settings.neutralDetailPreference,null);
 r.setSettings({neutralDetailPreference:next});
 assert.equal(h.neutralDetailReservation.selectedProfile(),current);
 assert.equal(loadSettings(s).neutralDetailPreference,next);
 const nextHost=host();nextHost.setNeutralDetailPreference(loadSettings(s).neutralDetailPreference);
 assert.equal(nextHost.neutralDetailReservation.selectProfile(true,0)?.identity,next);
 r.setSettings({neutralDetailPreference:'unknown'});
 assert.equal(loadSettings(s).neutralDetailPreference,null);
 r.setSettings({neutralDetailPreference:next});
 r.setSettings({...DEFAULT_SETTINGS});
 assert.equal(loadSettings(s).neutralDetailPreference,null);
 assert.equal(h.neutralDetailReservation.selectedProfile(),current);
 const unlocked=host(),u=runtimeMock(s,unlocked);
 u.setSettings({neutralDetailPreference:next});
 assert.equal(unlocked.neutralDetailReservation.selectedProfile(),null);
 assert.equal(unlocked.neutralDetailReservation.selectProfile(true,0)?.identity,next);
});
test('non-solo or preview host never pins from preference and UI distinguishes current and next choice',()=>{
 const s=storage({quality:'high'}),h=host(false),r=runtimeMock(s,h,false,true);
 r.setSettings({neutralDetailPreference:all[3].identity});
 assert.equal(h.neutralDetailReservation.preferredIdentity(),null);
 assert.equal(h.neutralDetailReservation.selectedProfile(),null);
 assert.equal(h.setNeutralDetailPreference(all[3].identity),false);
 assert.match(game,/value=\{view.settings.neutralDetailPreference\?\?''\}/);
 assert.match(game,/Current reserved profile:/);
 assert.match(game,/selection applies on the next visit/);
 assert.match(game,/disabled=\{detail.stage==='unavailable'\}/);
});

test('pair preference is explicit, only the two budgeted identities can persist it, and reset clears it',()=>{
 const candidates=['adult-older-formal-dark-suit','adult-fictional-service-formal'];
 for(const p of all){
  const s=storage({quality:'high',neutralDetailPreference:p.identity,neutralDetailPair:true});
  assert.equal(loadSettings(s).neutralDetailPair,candidates.includes(p.identity));
 }
 for(const bad of [undefined,null,'true',1,{},[]])assert.equal(loadSettings(storage({quality:'high',neutralDetailPreference:candidates[0],neutralDetailPair:bad})).neutralDetailPair,false);
 assert.equal(DEFAULT_SETTINGS.neutralDetailPair,false);
 const s=storage({quality:'high',neutralDetailPreference:candidates[0],neutralDetailPair:true}),h=host(),r=runtimeMock(s,h);
 r.setSettings({neutralDetailPreference:all[0].identity});assert.equal(loadSettings(s).neutralDetailPair,false);
 r.setSettings({neutralDetailPreference:candidates[1],neutralDetailPair:true});assert.equal(loadSettings(s).neutralDetailPair,true);
 r.setSettings({...DEFAULT_SETTINGS});assert.equal(loadSettings(s).neutralDetailPair,false);
});

test('actual Career setter caps at 60 without mutating stored story/royale preference',()=>{
 const s=storage({quality:'high',targetFps:120}),r=runtimeMock(s,host());
 r.setSettings({targetFps:120});
 assert.equal(r.settings.targetFps,60);
 assert.equal(loadSettings(s).targetFps,120);
 assert.equal(readCareerTargetFps(s,120),60);
 r.setSettings({targetFps:50});
 assert.equal(r.settings.targetFps,50);
 assert.equal(readCareerTargetFps(s,120),50);
 assert.equal(loadSettings(s).quality,'high');
 const royale=runtimeMock(s,host(false),false,true);
 royale.setSettings({targetFps:90});
 assert.equal(royale.settings.targetFps,90);
 assert.equal(loadSettings(s).targetFps,90);
 assert.equal(readCareerTargetFps(s,90),50);
});
