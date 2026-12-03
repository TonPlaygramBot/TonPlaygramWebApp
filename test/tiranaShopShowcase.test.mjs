import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=new URL('../webapp/',import.meta.url);
const dir=fileURLToPath(root).replace(/\/$/,'');
const req=createRequire(dir+'/package.json');
const esbuild=req('./node_modules/esbuild');
const T=await import(dir+'/node_modules/three/build/three.module.js');
const cityStores=readFileSync(new URL('src/games/tiranastreets-november/population/CityStores.ts',root),'utf8');
assert.match(cityStores,/new WeaponStoreInterior\(\)/);
assert.match(cityStores,/this\.template\.group\.clone\(true\)/);
assert.match(cityStores,/distance<55\)this.template.updateDisplays\(room\)/);
const detail=readFileSync(new URL('src/games/tiranastreets-november/shopShowcase.ts',root),'utf8').replace("from 'three'", "from 'file://"+dir+"/node_modules/three/build/three.module.js'");
const detailCode=esbuild.transformSync(detail,{loader:'ts',format:'esm'}).code;
const detailUrl='data:text/javascript;base64,'+Buffer.from(detailCode).toString('base64');
const source=readFileSync(new URL('src/games/tiranastreets-november/WeaponStoreInterior.ts',root),'utf8').replace("from './shopShowcase'",'from '+JSON.stringify(detailUrl))
 .replace("from 'three'", "from 'file://"+dir+"/node_modules/three/build/three.module.js'")
 .replace("from 'three/examples", "from 'file://"+dir+"/node_modules/three/examples")
 .replace(/import .*from '.\/shared\/engine.mjs';/, "const SPAWN={x:0,z:0};")
 .replace(/import .*from '.\/weaponStoreCatalog.mjs';/, "const WEAPON_STORE_CATALOG=[{category:'sidearm',id:'mock-display',weaponId:'mock-display'}];")
 .replace(/import .*from '.\/shared\/uploadedWeapons.mjs';/, "const UPLOADED_WEAPONS=[];")
 .replace("from 'three/examples/jsm/loaders/GLTFLoader.js'","from 'file://"+dir+"/node_modules/three/examples/jsm/loaders/GLTFLoader.js'")
 .replace(/import .*from '.\/weaponModelResources';/, "const disposeWeaponResources=()=>{};");
let calls=0,disposals=0,modelLoads=0;
let modelReady;
const {GLTFLoader}=await import(dir+'/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
const bytes=readFileSync(new URL('public/assets/tirana-streets/retail-showcase.glb',root));
GLTFLoader.prototype.loadAsync=function(url){modelLoads++;assert.match(url,/retail-showcase.glb$/);return modelReady=this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');};
T.TextureLoader.prototype.load=function(url,onLoad){ calls++;assert.match(url,/weathered_brown_planks-diff.jpg$/);const map=new T.Texture();map.addEventListener('dispose',()=>disposals++);onLoad(map);return map;};
const {code}=esbuild.transformSync(source,{loader:'ts',format:'esm'});
const {WeaponStoreInterior}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const template=new WeaponStoreInterior();
const cases=template.group.children.filter(o=>o.name.startsWith('Shop showcase: fallback:'));
assert.equal(cases.length,4);
const hitBounds=new T.Box3(new T.Vector3(-4,0,-8.45),new T.Vector3(4,1.075,-7.35));
for (const obj of cases) {obj.geometry.computeBoundingBox();assert.ok(hitBounds.containsBox(obj.geometry.boundingBox),obj.name+JSON.stringify(obj.geometry.boundingBox));}
assert.ok(cases[3].material.transparent);assert.equal(cases[3].material.depthWrite,false);assert.equal(cases[3].castShadow,false);
const counterTriangles=cases.reduce((sum,obj)=>sum+obj.geometry.index.count/3,0);assert.ok(counterTriangles<=450,counterTriangles);
assert.equal(calls,0);
const A=template.group.clone(true),B=template.group.clone(true);
template.updateDisplays(A);template.updateDisplays(B);
assert.equal(calls,1);
assert.equal(A.getObjectByName(cases[1].name).material.map.colorSpace,T.SRGBColorSpace);
assert.equal(A.getObjectByName(cases[3].name).geometry,B.getObjectByName(cases[3].name).geometry);
await modelReady;
template.updateDisplays(A);template.updateDisplays(B);
assert.equal(modelLoads,1);
const open=A.getObjectByName('Shop showcase: imported detail'),other=B.getObjectByName('Shop showcase: imported detail');
assert.ok(open?.visible&&other?.visible);
assert.equal(open.children.length,8);
const importedTriangles=open.children.reduce((n,o)=>n+(o.geometry.index?.count??o.geometry.attributes.position.count)*o.count/3,0);
assert.equal(importedTriangles,8320);assert.ok(hitBounds.containsBox(new T.Box3().setFromObject(open)));
assert.strictEqual(open.children[0].geometry,other.children[0].geometry);
const falls=()=>A.getObjectByName(cases[0].name).visible;
assert.equal(falls(),false);
template.setShowcaseDetail(A,false);
assert.equal(open.visible,false);assert.equal(falls(),true);
assert.equal(other.visible,true);
template.dispose();
assert.equal(disposals,1);
console.log(JSON.stringify({draws:cases.length,counterTriangles,checks:["collision envelope","alpha/shadows","shared geometry","one deferred texture load","texture lifecycle"]}));