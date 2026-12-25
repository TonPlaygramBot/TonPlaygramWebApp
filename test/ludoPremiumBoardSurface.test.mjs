import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLudoPremiumTileGeometry,createLudoPremiumBoardCarrier,createLudoGoldCellInlay,acquireLudoGlaze,releaseLudoGlaze,applyLudoPremiumTileMaterial } from '../webapp/src/utils/ludoPremiumBoardSurface.ts';
import { setLudoTileHighlight,updateLudoTileGlow,LUDO_TILE_GLOW_SECONDS } from '../webapp/src/utils/ludoTokenPresentation.ts';
import { chooseDistinctLudoAiFlags } from '../webapp/src/utils/ludoAiPresentation.js';
import { FLAG_EMOJIS } from '../webapp/src/utils/flagEmojis.js';
import { readFileSync } from 'node:fs';
const requireWebapp=createRequire(new URL('../webapp/package.json',import.meta.url));
const T=requireWebapp('three');
const avatarSource=readFileSync(new URL('../webapp/src/utils/avatarUtils.js',import.meta.url),'utf8');
const countryNames=JSON.parse(readFileSync(new URL('../webapp/src/utils/countryNames.json',import.meta.url),'utf8'));
const {emoji}=requireWebapp('emoji-name-map');
const emojiToNameMap=Object.fromEntries(Object.entries(emoji).map(([name,char])=>[char,name]));
const regionNames=new Intl.DisplayNames(['en'],{type:'region'});
const avatarToName=Function('emojiToNameMap','countryNames','regionNames','return ('+avatarSource.slice(avatarSource.indexOf('export function avatarToName')).replace('export function','function')+')')(emojiToNameMap,countryNames,regionNames);

test('ceramic profile preserves footprint, top ray hit, valid UVs and visible face normals',()=>{
 const g=createLudoPremiumTileGeometry(.069,.018),b=g.boundingBox.getSize(new T.Vector3());
 for(const [i,value] of b.toArray().entries()) assert.ok(Math.abs(value-[.069,.018,.069][i])<1e-8);
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial());mesh.position.y=.009;mesh.updateMatrixWorld(true);
 const ray=new T.Raycaster(new T.Vector3(0,.2,0),new T.Vector3(0,-1,0));
 for(let x=-.025;x<=.025;x+=.005)for(let z=-.025;z<=.025;z+=.005){
  ray.ray.origin.set(x,.2,z);assert.ok(Math.abs(ray.intersectObject(mesh)[0].point.y-.018)<1e-8);
 }
 const uv=g.attributes.uv,n=g.attributes.normal;assert.equal(g.attributes.position.count/3,64);
 for(let i=0;i<n.count;i+=3){
  const a=new T.Vector2().fromBufferAttribute(uv,i),b=new T.Vector2().fromBufferAttribute(uv,i+1),c=new T.Vector2().fromBufferAttribute(uv,i+2);
  assert.ok(Math.abs(b.sub(a).cross(c.sub(a)))>1e-10);assert.ok(Number.isFinite(n.getY(i)));
 }
});
test('carrier and instanced gold trim are noninteractive, recessed and bounded',()=>{
 const carrier=createLudoPremiumBoardCarrier(15,.075);carrier.geometry.computeBoundingBox();const cb=carrier.geometry.boundingBox;
 assert.ok(cb.max.x<=.5625&&cb.min.x>=-.5625&&cb.max.z<=.5625&&cb.min.z>=-.5625&&cb.max.y<.018);
 const locations=[new T.Vector3(.2,.009,.2),new T.Vector3(-.2,.009,.2)];
 const inlay=createLudoGoldCellInlay(locations,.069,.018);assert.equal(inlay.count,2);inlay.geometry.computeBoundingBox();
 const size=inlay.geometry.boundingBox.getSize(new T.Vector3());assert.ok(size.x<.069&&size.z<.069);
 const hits=[];carrier.raycast(null,hits);inlay.raycast(null,hits);assert.equal(hits.length,0);
 assert.equal(inlay.castShadow,false);
});
test('one deterministic glaze texture per board, bounded bytes and single disposal',()=>{
 const board=new T.Group(),map=acquireLudoGlaze(board),other=acquireLudoGlaze(new T.Group());
 assert.strictEqual(acquireLudoGlaze(board),map);assert.notStrictEqual(other,map);
 assert.deepEqual(map.image.data,other.image.data);
 assert.equal(map.image.data.byteLength,512*512*4);
 let disposed=0;map.addEventListener('dispose',()=>disposed++);releaseLudoGlaze(board);releaseLudoGlaze(board);assert.equal(disposed,1);
});
test('landing pulse shows exact token colour, rings remain inside tile and restores all material properties',()=>{
 const tile=new T.Mesh(createLudoPremiumTileGeometry(.069,.018),new T.MeshStandardMaterial({color:0xfef9ef}));
 applyLudoPremiumTileMaterial(tile.material);tile.userData.boardTile={baseColor:tile.material.color.clone()};
 const base=tile.material.color.clone(),roughness=tile.material.roughness,emissive=tile.material.emissive.clone(),intensity=tile.material.emissiveIntensity;
 setLudoTileHighlight(tile,true,0xad52f1);assert.equal(tile.material.color.getHex(),0xad52f1);assert.equal(tile.children.length,2);
 for(let i=0;i<=50;i++){
   for(const layer of tile.children){layer.updateMatrixWorld(true);const b=new T.Box3().setFromObject(layer).getSize(new T.Vector3());assert.ok(b.x<=.069001&&b.z<=.069001);}
   updateLudoTileGlow(tile,LUDO_TILE_GLOW_SECONDS/50);
 }
 updateLudoTileGlow(tile,.1);
 assert.ok(tile.material.color.equals(base));assert.ok(tile.material.emissive.equals(emissive));assert.equal(tile.material.emissiveIntensity,intensity);assert.equal(tile.material.roughness,roughness);assert.ok(tile.children.every(layer=>!layer.visible));
});
test('local AI country names are unique with duplicate overrides and seeded draws',()=>{
 let seed=0x4e3243;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<1000;i++){const f=FLAG_EMOJIS[i%FLAG_EMOJIS.length],result=chooseDistinctLudoAiFlags([f,f,f],FLAG_EMOJIS,3,avatarToName,random);assert.equal(result.length,3);assert.equal(result[0],f);assert.equal(new Set(result).size,3);assert.equal(new Set(result.map(x=>(avatarToName(x)||x).toLowerCase())).size,3);}
});
