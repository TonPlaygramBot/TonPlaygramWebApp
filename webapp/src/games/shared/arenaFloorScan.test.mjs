import test from 'node:test';
import assert from 'node:assert/strict';
import { floorMap, releaseArenaTexture } from './arenaGraphics.js';
class Canvas {
 constructor(){this.calls=[];this.ctx={canvas:this,createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),createPattern:()=>({}),getTransform:()=>({}),drawImage:(...a)=>this.calls.push(a)};for(const k of ['save','restore','fillRect','fillText','translate','scale','rotate','beginPath','arc','stroke','fill','setTransform'])this.ctx[k]=()=>{};}
 getContext(){return this.ctx}
}
class Texture extends EventTarget{
 constructor(image){super();this.image=image;this.userData={}}
 dispose(){this.dispatchEvent(new Event('dispose'))}
}
class FakeImage extends EventTarget{
 static all=[];
 constructor(){super();this.naturalWidth=this.naturalHeight=0;FakeImage.all.push(this)}
 set src(v){this.url=v}
 load(){this.naturalWidth=this.naturalHeight=512;this.dispatchEvent(new Event('load'));this.onload?.()}
 fail(){this.dispatchEvent(new Event('error'));this.onerror?.()}
}
globalThis.document={createElement:()=>new Canvas()};globalThis.Image=FakeImage;
const T={CanvasTexture:Texture,SRGBColorSpace:'srgb'};
const scan=()=>FakeImage.all.findLast(i=>i.url?.includes('woodfloor070'));
function create(name){FakeImage.all=[];return floorMap(T,name,[1.42,2.84])}
test('each billiards host keeps a full fallback then replaces one existing atlas exactly once',()=>{
 for(const name of ['Pool Royale','Snooker Royal']){
 const t=create(name),old=t.image;assert.equal(old.width,1024);assert.equal(old.height,1024);
 assert.equal(t.userData.floorScanApplied,undefined);const im=scan();assert.ok(im);im.load();
 assert.equal(t.userData.floorScanApplied,true);assert.notEqual(t.image,old);assert.equal(t.image.width,1024);assert.equal(t.image.height,1024);assert.equal(t.image.calls.filter(a=>a[0]===im).length,16);assert.ok(t.needsUpdate);const active=t.image;im.load();assert.equal(t.image,active);t.dispose();}
});
test('unrelated hosts never fetch the scan',()=>{const t=create('Snake & Ladder');assert.equal(scan(),undefined);t.dispose()});
test('failed scan retains old image and does not mark ready',()=>{const t=create('Pool Royale'),old=t.image;scan().fail();assert.equal(t.image,old);assert.equal(t.userData.floorScanApplied,undefined);t.dispose()});
test('final disposal before load cancels repaint',()=>{const t=create('Pool Royale'),old=t.image,im=scan();t.dispose();im.load();assert.equal(t.image,old);assert.equal(t.userData.floorScanApplied,undefined)});
test('context reupload before load preserves callback',()=>{const t=create('Snooker Royal'),old=t.image,im=scan();releaseArenaTexture(t);im.load();assert.notEqual(t.image,old);assert.equal(t.userData.floorScanApplied,true);t.dispose()});
