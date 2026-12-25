import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import {transformSync} from 'esbuild';
const source=fs.readFileSync(new URL('../src/games/tennis/render.ts',import.meta.url),'utf8'),start=source.indexOf('  private canUseHardSurroundDetail()'),end=source.indexOf('  setSurface(surface: Surface)',start);
assert.ok(start>=0&&end>start);
const js=transformSync('class Fixture {\n'+source.slice(start,end)+'\n}\nreturnValue=Fixture;', {loader:'ts',format:'esm'}).code;
function fixture({quality='high',surface='hard',webgl=true,memory=4,maxTextureSize=8192,saver=false,disposed=false}={}){
 class WebGLRenderer{capabilities={maxTextureSize}};const base={id:'original-512'},other={id:'clay'},mat={map:base,needsUpdate:false},tasks=[];let created=0,cancelled=0;
 const env={THREE:{WebGLRenderer},navigator:{deviceMemory:memory},dataSaverEnabled:()=>saver,createHardSurroundDetailJob:callback=>{created++;const t={callback,cancel:false};tasks.push(t);return()=>{t.cancel=true;cancelled++}}};
 const C=new Function('THREE','navigator','dataSaverEnabled','createHardSurroundDetailJob','let returnValue;'+js+'\nreturn returnValue;')(env.THREE,env.navigator,env.dataSaverEnabled,env.createHardSurroundDetailJob);
 const v=new C();Object.assign(v,{quality,surface,disposed,renderer:webgl?new WebGLRenderer():{},surround:{material:mat},hardSurroundDetail:null,hardSurroundCancel:undefined,hardSurroundEpoch:0,surfaceMaps:new Map([['hard',[null,base]]])});
 return{v,base,other,mat,tasks,created:()=>created,cancelled:()=>cancelled};
}
const detail=()=>({disposeCount:0,dispose(){this.disposeCount++}});
test('only eligible high hard WebGL with known memory and no saver allocates one job',()=>{
 for(const props of [{quality:'low'},{surface:'clay'},{surface:'grass'},{webgl:false},{memory:2},{memory:undefined},{memory:NaN},{maxTextureSize:512},{saver:true},{disposed:true}]){
  // Explicit undefined memory simulates property absence.
  const f=fixture(props.memory===undefined&&Object.hasOwn(props,'memory')?{...props,memory:NaN}:props);f.v.syncHardSurroundDetail();assert.equal(f.created(),0);
 }
 const f=fixture();for(let i=0;i<12;i++)f.v.syncHardSurroundDetail();assert.equal(f.created(),1);assert.equal(f.mat.map,f.base);
 const d=detail();f.tasks[0].callback(d);assert.equal(f.mat.map,d);for(let i=0;i<12;i++)f.v.syncHardSurroundDetail();assert.equal(f.created(),1);
});
test('low quality or disposal restores old map and releases detail exactly once',()=>{
 for(const key of ['quality','disposed']){
  const f=fixture();f.v.syncHardSurroundDetail();const d=detail();f.tasks[0].callback(d);f.v[key]=key==='quality'?'low':true;f.v.syncHardSurroundDetail();assert.equal(f.mat.map,f.base);assert.equal(d.disposeCount,1);f.v.syncHardSurroundDetail();assert.equal(d.disposeCount,1);
 }
 const f=fixture();f.v.syncHardSurroundDetail();const d=detail();f.tasks[0].callback(d);f.v.surface='clay';f.mat.map=f.other;f.v.syncHardSurroundDetail();assert.equal(f.mat.map,f.other);assert.equal(d.disposeCount,1);
});
test('cancelled and stale completion never attaches a native map after state changes',()=>{
 const f=fixture();f.v.syncHardSurroundDetail();f.v.quality='low';f.v.syncHardSurroundDetail();assert.equal(f.cancelled(),1);assert.equal(f.tasks[0].cancel,true);
 const stale=detail();f.tasks[0].callback(stale);assert.equal(stale.disposeCount,1);assert.equal(f.mat.map,f.base);
 f.v.quality='high';f.v.syncHardSurroundDetail();assert.equal(f.created(),2);const fresh=detail();f.tasks[1].callback(fresh);assert.equal(f.mat.map,fresh);
 const g=fixture();g.v.syncHardSurroundDetail();g.v.surface='grass';g.mat.map=g.other;g.v.syncHardSurroundDetail();const d=detail();g.tasks[0].callback(d);assert.equal(d.disposeCount,1);assert.equal(g.mat.map,g.other);
});
test('new lifecycle only invoked after quality/surface assignment and before original disposal',()=>{
 assert.match(source,/this\.quality = quality;\s*this\.syncHardSurroundDetail\(\)/);
 assert.match(source,/material\.roughness = surface === 'hard' \? 0\.91 : 1;\s*material\.needsUpdate = true;\s*}\);\s*this\.syncHardSurroundDetail\(\)/);
 assert.match(source,/this\.disposed = true;\s*this\.syncHardSurroundDetail\(\);\s*this\.clearDetailedLocalAppearance/);
});
