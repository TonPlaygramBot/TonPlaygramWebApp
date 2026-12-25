// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const source=await readFile(new URL('./MurlanRoyaleArena.jsx',import.meta.url),'utf8');
const geometry=await readFile(new URL('../../utils/cards3d.js',import.meta.url),'utf8');
const from=(s,a,b)=>{const i=s.indexOf(a),j=b?s.indexOf(b,i+a.length):s.length;if(i<0||j<i)throw Error('source anchor '+a);return s.slice(i,j);};
function fixture(){
 const code=from(source,'function createDeck()','function shuffleInPlace')+
 from(source,'function updateCardFace','function setCommunityCardLegibility')+
 from(source,'const CARD_FRONT_BASE_COLOR','function buildStandardPipLayout')+
 from(source,'function applyCardThemeMaterials',null)+
 from(geometry,'export function createCardGeometry','export function createCardMesh').replace('export function','function');
 const f=new Function('THREE','RoundedBoxGeometry',`
 const SUITS=['♣','♦','♥','♠'];
 const makeCardFace=()=>new THREE.DataTexture(new Uint8Array([200,180,160,255]),1,1);
 const makeCardBackTexture=()=>new THREE.DataTexture(new Uint8Array([24,42,55,255]),1,1);
 ${code}
 return {createDeck,createCardMesh,createCardGeometry,updateCardFace,applyHandCardLayering,applyTableCardLayering,setBackLogoOrientation,applyCardThemeMaterials};
 `)(THREE,RoundedBoxGeometry);return f;
}
describe('Murlan card edge material ownership',()=>{
 it('preserves all six geometry slots while retaining four materials per card',()=>{
  const f=fixture(),geometry=f.createCardGeometry(.312,.4368,.0078,{rounded:true,cornerRadiusRatio:.31,segments:14}),cache=new Map(),cardMap=new Map();
  const t={id:'base',edgeColor:'#f5f7fb',backColor:'#16273b'},next={id:'next',edgeColor:'#dedad0',backColor:'#5a2020'};
  const all=new Set();
  for(const card of f.createDeck()){
   const mesh=f.createCardMesh(card,geometry,cache,t);cardMap.set(card.id,{mesh});expect(mesh.material.length).toBe(6);
   expect(new Set(mesh.material.slice(0,4)).size).toBe(1);expect(mesh.material[0]).not.toBe(mesh.material[4]);expect(mesh.material[0]).not.toBe(mesh.material[5]);
   for(const m of [...mesh.material,mesh.userData.hiddenMaterial])all.add(m);
   f.updateCardFace(mesh,'back');f.setBackLogoOrientation(mesh,'top');f.applyHandCardLayering(mesh,true);expect(mesh.material[0].depthWrite).toBe(false);
   f.applyTableCardLayering(mesh);expect(mesh.material[0].depthWrite).toBe(true);
  }
  expect(cardMap.size).toBe(54);expect(all.size).toBe(216);expect(geometry.groups.map(g=>g.materialIndex)).toEqual([0,1,2,3,4,5]);
  f.applyCardThemeMaterials({cardMap,faceTextureCache:cache},next,true);
  for(const {mesh} of cardMap.values())expect(mesh.material[0].color.getHex()).toBe(new THREE.Color(next.edgeColor).getHex());
  let disposed=0;for(const m of all){m.addEventListener('dispose',()=>disposed++);m.dispose();}expect(disposed).toBe(216);
  for(const {mesh} of cardMap.values()){mesh.userData.backTexture?.dispose();mesh.userData.backLogoOrientedTexture?.dispose();}geometry.dispose();
 });
});
