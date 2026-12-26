import test from 'node:test';
import assert from 'node:assert/strict';
import { floorMap, releaseArenaTexture, arenaFloorResolution } from './arenaGraphics.js';
class Canvas {
 constructor(){this.calls=[];this.ctx={canvas:this,createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),createPattern:()=>({}),getTransform:()=>({}),drawImage:(...a)=>this.calls.push(a)};for(const k of ['save','restore','fillRect','fillText','translate','scale','rotate','beginPath','arc','stroke','fill','setTransform'])this.ctx[k]=()=>{};}
 getContext(){return this.ctx}
}
class Texture extends EventTarget{
 constructor(image){super();this.image=image;this.userData={};this.disposals=0}
 dispose(){this.disposals++;this.dispatchEvent(new Event('dispose'))}
}
class FakeImage extends EventTarget{
 static all=[];
 constructor(){super();this.naturalWidth=this.naturalHeight=0;FakeImage.all.push(this)}
 set src(v){this.url=v}
 load(size=512){this.naturalWidth=this.naturalHeight=size;this.dispatchEvent(new Event('load'));this.onload?.()}
 fail(){this.dispatchEvent(new Event('error'));this.onerror?.()}
}
globalThis.document={createElement:()=>new Canvas()};globalThis.Image=FakeImage;
const T={Texture,CanvasTexture:Texture,SRGBColorSpace:'srgb',RepeatWrapping:'repeat',LinearMipmapLinearFilter:'mips'};
const scan=()=>FakeImage.all.findLast(i=>i.url?.includes('woodfloor070'));
function create(name){FakeImage.all=[];return floorMap(T,name,[1.42,2.84])}
test('each billiards host keeps a full fallback then replaces one existing atlas exactly once',()=>{
 for(const name of ['Pool Royale','Snooker Royal']){
 const t=create(name),old=t.image;assert.equal(old.width,1024);assert.equal(old.height,1024);
 assert.equal(t.userData.floorScanApplied,undefined);const im=scan();assert.ok(im);im.load();
 assert.equal(t.userData.floorScanApplied,true);assert.notEqual(t.image,old);assert.equal(t.image.width,1024);assert.equal(t.image.height,1024);assert.equal(t.image.calls.filter(a=>a[0]===im).length,16);assert.ok(t.needsUpdate);const active=t.image;im.load();assert.equal(t.image,active);t.dispose();}
});
test('approved tabletop boards reuse the existing scan inside the 1K atlas',()=>{for(const name of ['Snake & Ladder','Four in Row Royal','Murlan Royale','Texas Hold’em','Checkers Battle Royal','Ludo Battle Royal']){const t=create(name),old=t.image,im=scan();assert.ok(im);assert.equal(t.userData.floorRepeatDetail,undefined);im.load();assert.equal(t.userData.floorScanApplied,true);assert.notEqual(t.image,old);assert.equal(t.image.width,1024);assert.equal(t.image.height,1024);assert.equal(t.image.calls.filter(a=>a[0]===im).length,16);assert.equal(t.userData.floorRepeatDetail,undefined);t.dispose();}});
test('unrelated hosts never fetch the scan',()=>{for(const name of ['Chess Battle Royal','Tennis Royal','Table Tennis Royal','Air Hockey','TonPlayGram']){const t=create(name);assert.equal(scan(),undefined);t.dispose();}});
test('failed scan retains old image and does not mark ready',()=>{const t=create('Pool Royale'),old=t.image;scan().fail();assert.equal(t.image,old);assert.equal(t.userData.floorScanApplied,undefined);t.dispose()});
test('final disposal before load cancels repaint',()=>{const t=create('Pool Royale'),old=t.image,im=scan();t.dispose();im.load();assert.equal(t.image,old);assert.equal(t.userData.floorScanApplied,undefined)});
test('context reupload before load preserves callback',()=>{const t=create('Snooker Royal'),old=t.image,im=scan();releaseArenaTexture(t);im.load();assert.notEqual(t.image,old);assert.equal(t.userData.floorScanApplied,true);t.dispose()});

test('high/ultra 2K native scan only on known supported memory without saver',()=>{
 const yes={isWebGLRenderer:true,capabilities:{isWebGL2:true,maxTextureSize:4096}};
 for(const game of ['Pool Royale','Snooker Royal','Chess Battle Royal'])for(const preset of ['fhd60','qhd90','uhd120',undefined])for(const memory of [undefined,4,8,16])for(const saver of [undefined,false,true])for(const renderer of [yes,{...yes,capabilities:{...yes.capabilities,isWebGL2:false}},{...yes,capabilities:{...yes.capabilities,maxTextureSize:1024}},undefined]){
  const expected=game!=='Chess Battle Royal'&&(preset==='qhd90'||preset==='uhd120')&&memory>=8&&saver!==true&&renderer===yes?2048:1024;
  assert.equal(arenaFloorResolution(renderer,game,preset,{deviceMemory:memory,connection:{saveData:saver}}),expected);
 }
});
test('high res fallback and scanned source keep immutable 2048 dimensions, one source and 16 native tiles',()=>{
 for(const game of ['Pool Royale','Snooker Royal']){
  FakeImage.all=[];const t=floorMap(T,game,[1.42,2.84],2048),old=t.image,im=scan();assert.equal(old.width,2048);assert.equal(old.height,2048);im.load();assert.equal(t.image.width,2048);assert.equal(t.image.height,2048);assert.equal(t.image.calls.filter(a=>a[0]===im).length,16);releaseArenaTexture(t);t.dispose();}
 FakeImage.all=[];const t=floorMap(T,'Chess Battle Royal',[1,1],2048);assert.equal(t.image.width,1024);assert.equal(scan(),undefined);t.dispose();
});

test('Ultra native repeat detail activates only after both verified dimensions load; fallback always remains complete',()=>{
 const high=()=>FakeImage.all.findLast(i=>i.url?.includes('color-1024-q92'));
 for(const game of ['Pool Royale','Snooker Royal'])for(const size of [1024,2048])for(const requested of [false,true]){
  FakeImage.all=[];const t=floorMap(T,game,[1.42,2.84],size,requested),detail=t.userData.floorRepeatDetail;
  assert.equal(Boolean(detail),size===2048&&requested);assert.equal(high(),undefined);
  scan().load();const fallback=t.image;
  if(!detail){assert.equal(high(),undefined);t.dispose();continue;}
  assert.equal(detail.enabled.value,0);assert.equal(detail.texture.value,t);
  high().load(1024);assert.equal(t.userData.floorNativeRepeatApplied,true);
  assert.notEqual(t.image,fallback);assert.equal(t.image.width,2048);assert.equal(t.image.height,2048);
  const tile=detail.texture.value;assert.equal(detail.enabled.value,1);assert.equal(tile.wrapS,'repeat');assert.equal(tile.wrapT,'repeat');
  releaseArenaTexture(t);releaseArenaTexture(tile);assert.equal(tile.disposals,1); // GL re-upload, not final retirement
  t.dispose();assert.equal(tile.disposals,2);
 }
});
test('Ultra tile failure, bad size and final disposal cannot overwrite 2K fallback or leak tile',()=>{
 for(const mode of ['failure','wrong','disposed','context']) {
  FakeImage.all=[];const t=floorMap(T,'Pool Royale',[1,2],2048,true);scan().load();const fallback=t.image,detail=t.userData.floorRepeatDetail;
  const high=FakeImage.all.findLast(i=>i.url?.includes('color-1024-q92'));assert.ok(high);
  if(mode==='failure')high.fail();else if(mode==='wrong')high.load(512);else if(mode==='disposed'){t.dispose();high.load(1024);}else{releaseArenaTexture(t);high.load(1024);}
  if(mode==='context'){assert.equal(detail.enabled.value,1);assert.notEqual(t.image,fallback);t.dispose();}
  else {assert.equal(detail.enabled.value,0);assert.equal(t.image,fallback);assert.equal(detail.texture.value,t);t.dispose();}
 }
});
