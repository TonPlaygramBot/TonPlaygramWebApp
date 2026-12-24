import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {transform} from 'esbuild';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
globalThis.self=globalThis;
const source=fs.readFileSync(new URL('../webapp/src/games/tiranastreets-november/BikeVisuals.ts',import.meta.url),'utf8');
const city=fs.readFileSync(new URL('../webapp/src/games/tiranastreets-november/cityBaseRenderer.ts',import.meta.url),'utf8');
const start=source.indexOf('const MOTORCYCLE_DETAIL='),end=source.indexOf('/** Shared wheel geometry',start);
assert.ok(start>=0&&end>start);
const nightStart=source.indexOf(' setLampNight(night:number)'),nightEnd=source.indexOf(' constructor()',nightStart);
assert.ok(nightStart>=0&&nightEnd>nightStart);
const {code}=await transform(source.slice(start,end)+'class LampHarness {motorcycleLampLevel=0;motorcycleLamps?:MotorcycleLamp[];'+source.slice(nightStart,nightEnd)+'}',{loader:'ts'});
const {prepareMotorcycleLamps,updateMotorcycleLampLevel,applyMotorcycleLampMaterials,LampHarness}=new Function('T',code+';return {prepareMotorcycleLamps,updateMotorcycleLampLevel,applyMotorcycleLampMaterials,LampHarness}')(T);
const hashes={moto:'06c457fd527b37cbcc34c176f7731d5045a4ed4a74a6aebdfdcd84dccb601a26',motolow:'4fb626649621110a03bb94389e8115e462da0e31ef3098a2db160c90f45a819b'};
async function getModel(key){
 const filename=key==='moto'?'street-motorcycle-detail.glb':'street-motorcycle.glb';
 const b=fs.readFileSync(new URL('../webapp/public/assets/tirana-streets/city-mobility/'+filename,import.meta.url));
 assert.equal(createHash('sha256').update(b).digest('hex'),hashes[key]);
 const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 g.scene.updateMatrixWorld(true);return {root:g.scene,bytes:b.length};
}
assert.match(source,/this\.motorcycleLampLevel>0&&\(!!e\.driver\|\|traffic\.includes\(e\)\)/);
assert.match(source,/if\(id===MOTORCYCLE_DETAIL\)\{/);
assert.match(source,/for\(const lamp of this\.motorcycleLamps\)lamp\.lit\.dispose\(\)/);
assert.match(city,/canPoseScooterRider\(this\.models\.get\('character'\)\),state\.traffic\)/);
assert.match(city,/this\.atmosphere\.update\(this\.clock,this\.camera,this\.quality === "battery"\);\s*this\.bikeFleet\.setLampNight\(this\.atmosphere\.current\.night\)/);

const {root,bytes}=await getModel("moto"),low=await getModel("motolow");
let assertions=0;function ok(x,msg="assertion"){assertions++;if(!x)throw Error(msg)};function eq(a,b,msg){ok(JSON.stringify(a)===JSON.stringify(b),msg||"equality failed")};
const props=m=>({name:m.name,color:m.color.toArray(),roughness:m.roughness,metalness:m.metalness,opacity:m.opacity,transparent:m.transparent,side:m.side,depthWrite:m.depthWrite,emissive:m.emissive.toArray(),emissiveIntensity:m.emissiveIntensity,tex:Object.values(m).filter(x=>x?.isTexture).map(x=>x.uuid)});
const capture=o=>{o.updateMatrixWorld(true);let a=[];o.traverse(m=>{if(m.isMesh)a.push({name:m.name,geo:m.geometry,material:m.material,world:m.matrixWorld.elements.slice(),props:props(m.material),bounds:new T.Box3().setFromObject(m,true).min.toArray().concat(new T.Box3().setFromObject(m,true).max.toArray())});});return a};
const original=capture(root),lowOriginal=capture(low.root);const lamps=prepareMotorcycleLamps(root);ok(lamps?.length===2,"pin gate");ok(!prepareMotorcycleLamps(low.root),"base model not eligible");eq(capture(low.root).map(x=>x.props),lowOriginal.map(x=>x.props));eq(capture(root).map(x=>x.props),original.map(x=>x.props));ok(lamps.every(l=>l.original!==l.lit&&l.original.name===l.lit.name),"distinct shared lit copies");ok(lamps.every(l=>props(l.original).tex.length===0&&props(l.lit).tex.length===0),"no textures");
const active=root.clone(true),parked=root.clone(true),other=root.clone(true);applyMotorcycleLampMaterials(active,lamps,true);applyMotorcycleLampMaterials(parked,lamps,false);applyMotorcycleLampMaterials(other,lamps,true);
for(const level of [0,.25,.5,.75,1,0]){updateMotorcycleLampLevel(lamps,level);const a=capture(active),b=capture(parked),c=capture(other),d=capture(root);
for(let i=0;i<original.length;i++){
 for(const n of [a,b,c,d]){ok(n[i].geo===original[i].geo,"geometry ref");eq(n[i].world,original[i].world,"world matrix");eq(n[i].bounds,original[i].bounds,"bounds");}
 eq(b[i].props,original[i].props);eq(d[i].props,original[i].props);
 const lamp=lamps.find(x=>x.name===a[i].name);
 if(lamp){ok(a[i].material===lamp.lit&&c[i].material===lamp.lit&&b[i].material===lamp.original,"shared active/parked variants");eq(a[i].props.emissive,lamp.original.color.clone().multiplyScalar(lamp.strength*level).toArray());const {emissive:_,...pa}=a[i].props,{emissive:__,...po}=original[i].props;eq(pa,po,"only emission differs");}
 else {ok(a[i].material===original[i].material&&b[i].material===original[i].material&&c[i].material===original[i].material,"body original");eq(a[i].props,original[i].props);}
}}
applyMotorcycleLampMaterials(active,lamps,false);ok(capture(active).every((x,i)=>x.material===original[i].material),"restores all original");applyMotorcycleLampMaterials(active,lamps,true);ok(capture(active).filter(x=>lamps.some(l=>l.name===x.name)).every(x=>x.material===lamps.find(l=>l.name===x.name).lit),"switch reuses two lit copies");
const invalid=await getModel("moto");invalid.root.getObjectByName("Tirana_Mobility_CC0_tail").material.opacity=.1; // opacity alone not affecting rendering if transparent false, but gate should also reject so check other field
ok(!prepareMotorcycleLamps(invalid.root),"wrong material must reject whole pair");
const shared=await getModel("moto");const clone=new T.Mesh(new T.BoxGeometry(),shared.root.getObjectByName("Tirana_Mobility_CC0_tail").material);shared.root.add(clone);ok(!prepareMotorcycleLamps(shared.root),"reject shared lamp material");
updateMotorcycleLampLevel(lamps,1);
const harness=new LampHarness();harness.motorcycleLamps=lamps;
for(const night of [0,.1,.18,.3,.5,.8,1,1,.5,0,NaN]){
 harness.setLampNight(night);
 const expected=T.MathUtils.smoothstep(Number.isFinite(night)?night:0,.18,.80);
 eq(harness.motorcycleLampLevel,expected);
 for(const lamp of lamps)eq(lamp.lit.emissive.toArray(),lamp.original.color.clone().multiplyScalar(lamp.strength*expected).toArray());
}
for(const lamp of lamps)lamp.lit.dispose();
console.log(JSON.stringify({assertions,bytes,lowBytes:low.bytes,meshes:original.length,triangles:original.reduce((s,g)=>s+g.geo.index.count/3,0),noTextures:true,allOriginalGeometry:true,parkedOriginal:true}));
