import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('../webapp',import.meta.url));
const req=createRequire(dir+'/package.json');
const esbuild=req('./node_modules/esbuild');
const T=await import(dir+'/node_modules/three/build/three.module.js');
const root=new URL('../webapp/src/games/tiranastreets-november/',import.meta.url);
const cityStores=readFileSync(new URL('population/CityStores.ts',root),'utf8');
assert.match(cityStores,/new WeaponStoreInterior\(\)/);
assert.match(cityStores,/this\.template\.group\.clone\(true\)/);
const source=readFileSync(new URL('WeaponStoreInterior.ts',root),'utf8')
 .replace("from 'three'", "from 'file://"+dir+"/node_modules/three/build/three.module.js'")
 .replace("from 'three/examples", "from 'file://"+dir+"/node_modules/three/examples")
 .replace(/import .*from '.\/shared\/engine.mjs';/, "const SPAWN={x:0,z:0};")
 .replace(/import .*from '.\/weaponStoreCatalog.mjs';/, "const WEAPON_STORE_CATALOG=[{category:'sidearm',id:'mock-display',weaponId:'mock-display'}];")
 .replace(/import .*from '.\/shared\/uploadedWeapons.mjs';/, "const UPLOADED_WEAPONS=[];")
 .replace(/import .*from 'three\/examples\/jsm\/loaders\/GLTFLoader.js';/, "const GLTFLoader=class {};")
 .replace(/import .*from '.\/weaponModelResources';/, "const disposeWeaponResources=()=>{};");
let calls=0,disposals=0;
T.TextureLoader.prototype.load=function(url,onLoad){ calls++;assert.match(url,/weathered_brown_planks-diff.jpg$/);const map=new T.Texture();map.addEventListener('dispose',()=>disposals++);onLoad(map);return map;};
const {code}=esbuild.transformSync(source,{loader:'ts',format:'esm'});
const {WeaponStoreInterior}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const template=new WeaponStoreInterior();
const cases=template.group.children.filter(o=>o.name.startsWith('Shop showcase:'));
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
template.dispose();
assert.equal(disposals,1);
console.log(JSON.stringify({draws:cases.length,counterTriangles,checks:["collision envelope","alpha/shadows","shared geometry","one deferred texture load","texture lifecycle"]}));