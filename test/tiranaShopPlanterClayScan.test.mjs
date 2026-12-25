import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../webapp/package.json',import.meta.url)),T=require('three'),{transformSync}=require('esbuild');
const src=new URL('../webapp/src/games/tirana-street-life/',import.meta.url);
const raw=file=>readFileSync(new URL(file,src),'utf8');
const code=raw('shopPlanterClayScan.ts').replace(/^import.*\n/,'').replace('export function','function');
const scan=new Function('T',transformSync(code+'\nreturn shopPlanterClayScan;', {loader:'ts'}).code)(T);
const production=raw('shopPlanterFinish.ts').replace(/^import.*\n/gm,'').replace(/export function/g,'function');
const {shopPlanterMaterial,smoothShopPlanterFoliage}=new Function('T','shopPlanterClayScan',transformSync(production+'\nreturn {shopPlanterMaterial,smoothShopPlanterFoliage};',{loader:'ts'}).code)(T,scan);
test('official clay-only atlas crop exact bytes and sampling settings',()=>{
 const tex=scan();assert.equal(tex.image.width,128);assert.equal(tex.image.height,64);assert.equal(tex.image.data.length,32768);
 assert.equal(createHash('sha256').update(tex.image.data).digest('hex'),'3f58c0e747bd1fac7407ab436148c5c08cf824f13070eca592efd957b91adcc9');
 assert.equal(tex.colorSpace,T.NoColorSpace);assert.equal(tex.wrapS,T.MirroredRepeatWrapping);assert.equal(tex.wrapT,T.MirroredRepeatWrapping);assert.equal(tex.generateMipmaps,true);
 tex.dispose();
});
test('actual material scopes one scan to clay tags, leaves/petals/soil and lights remain separate; dispose once',()=>{
 const m=shopPlanterMaterial(),s={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}};m.onBeforeCompile(s,{});
 assert.equal(m.map,null);assert.equal(m.normalMap,null);assert.equal(m.side,T.DoubleSide);
 for(const text of ['if(finish<1.5 || (finish>2.5&&finish<3.5))','textureGrad(shopClayScan,clayUv,dx,dy)','(max(dot(local.xz,local.xz),.0001)*3.14159265)','float broadDetail=1.-smoothstep(.009,.035,px)','roughnessFactor=.98','roughnessFactor=.55','transmitted*directLight.color*planterLambert'])assert.ok(s.fragmentShader.includes(text),text);
 let releases=0;s.uniforms.shopClayScan.value.addEventListener('dispose',()=>releases++);m.dispose();m.dispose();assert.equal(releases,1);
 assert.equal(typeof smoothShopPlanterFoliage,'function');
});
test('existing 1452-vertex planter and its original foliage smoothness and instancing budget preserved',()=>{
 const geomSource=raw('outdoorCafeGeometry.ts').replace(/^import.*\n/gm,'').replace(/export (function|const)/g,'$1');
 const geometry=new Function('T','TABLE_SCALE',transformSync(geomSource+'\nreturn shopPlanterGeometry();',{loader:'ts'}).code)(T,.56);
 const expected={position:'7f2a419fa7c65f6db8cd8f4ab0f24f1e803fa9609a8532d21bcb27c1da242050',color:'dadecfc8311009cfc8f5b28f23f228b439e64e82d1a2663fcdb9bfd38ef9022a',normal:'7fe76f04c07b1c8ed6f11cd41b577811cd0fb6ede4ed3d482efe944c88e440f6'};
 const digest=a=>createHash('sha256').update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
 assert.equal(geometry.attributes.position.count,1452);
 for(const [key,hash] of Object.entries(expected))assert.equal(digest(geometry.attributes[key].array),hash);
 const tags=geometry.attributes.planterFinish;assert.equal(tags.array.byteLength,4356);assert.deepEqual([...new Set(Array.from({length:tags.count},(_,i)=>tags.getX(i)))].sort(),[1,2,3,4,5,6]);
 const normals=geometry.attributes.normal.array.slice();smoothShopPlanterFoliage(geometry);
 for(let i=0;i<tags.count;i++)if(tags.getX(i)!==4&&tags.getX(i)!==6)assert.deepEqual(geometry.attributes.normal.array.subarray(i*3,i*3+3),normals.subarray(i*3,i*3+3));
 assert.equal(digest(geometry.attributes.position.array),expected.position);assert.equal(digest(geometry.attributes.color.array),expected.color);
 const layer=raw('ShopPavingLayer.ts');assert.ok(layer.includes('shopPlanterMaterial(),24'));assert.ok(layer.includes('this.pots.count<(battery?8:24)'));assert.ok(layer.includes('this.pots.material.dispose()'));
 geometry.dispose();
});
