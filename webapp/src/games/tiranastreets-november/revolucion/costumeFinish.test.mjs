import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {createCostumeFinish} from './costumeFinish.mjs';
import {distantOutfit} from './distantHeadgear.mjs';

test('cosmetic finish restores pooled gear without editing shared source or geometry',()=>{
 const finish=createCostumeFinish();
 const source=new T.Group();
 const shell=new T.Mesh(new T.BoxGeometry(),new T.MeshPhongMaterial({color:0xffcc11}));
 const lens=new T.Mesh(new T.PlaneGeometry(),new T.MeshPhongMaterial({color:0xabcdef}));
 lens.name='Skyline mirror';source.add(shell,lens);
 const a=source.clone(),b=source.clone();
 a.children[0].visible=false;a.children[1].position.set(.01,.02,.03);
 const original=[shell.material,lens.material],aGeom=a.children.map(x=>x.geometry);
 const aApply=finish.bind([a]),bApply=finish.bind([b]);
 for(let i=0;i<100;i++){
   aApply(true);bApply(false);
   assert.notEqual(a.children[0].material,original[0]);assert.notEqual(a.children[1].material,original[1]);
   assert.equal(b.children[0].material,original[0]);assert.equal(b.children[1].material,original[1]);
   assert.equal(a.children[0].geometry,aGeom[0]);assert.equal(a.children[1].geometry,aGeom[1]);
   assert.equal(a.children[0].visible,false);assert.deepEqual(a.children[1].position.toArray(),[.01,.02,.03]);
   aApply(false);assert.equal(a.children[0].material,original[0]);assert.equal(a.children[1].material,original[1]);
 }
 assert.equal(shell.material,original[0]);assert.equal(lens.material,original[1]);
 const m=finish.ownership[1].material,map=m.map;
 assert.equal(map.image.width,64);assert.equal(map.image.height,16);
 assert.equal(map.image.data.length,4096);
 assert.notDeepEqual([...map.image.data.slice(0,3)],[...map.image.data.slice(4*24,4*24+3)]);
});
test('distance palette changes appearance only, preserving visibility and geometry contract',()=>{
 const tex=new T.DataTexture(new Uint8Array(8*2*4).fill(255),8,2);
 const source=new T.MeshPhongMaterial({map:tex});
 const front=distantOutfit(source,'front'), ordinary=distantOutfit(source,'marcher'), helper=distantOutfit(source,'helper');
 for(let i=0;i<8;i++){
  assert.equal(front.map.image.data[i*4+3],255);assert.equal(ordinary.map.image.data[i*4+3],i<5?255:0);
  assert.equal(helper.map.image.data[i*4+3],0);
 }
 assert.ok(front.map.image.data[5*4]<64&&front.map.image.data[5*4+1]<64);
 assert.equal(front.map.image.data[32+3*4+3],0);
 assert.equal(ordinary.map.image.data[32+3*4+3],255);
 assert.equal(source.map,tex);
 for(const c of [front,ordinary,helper]){c.map.dispose();c.dispose();}
});
