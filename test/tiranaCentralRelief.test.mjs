import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../webapp/public/vendor/three/build/three.module.js';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';
import {cityFacadeCharacter} from '../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs';
import {upperWindowCentres} from '../webapp/src/games/tirana-city-source/centralStoreys.mjs';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {windowBayDimensions,windowVertex} from '../webapp/src/games/tirana-neighbourhood/wallWindows.mjs';
import {centralAnonymousRoofEligible,partitionCentralAnonymousRoof} from '../webapp/src/games/tiranastreets-november/centralAnonymousRoofs.mjs';
import {centralReliefPalette,markCentralRelief,indexCentralWalls} from '../webapp/src/games/tiranastreets-november/centralReliefGrid.mjs';
const host=readFileSync(new URL('../webapp/src/games/tiranastreets-november/cityBaseRenderer.ts',import.meta.url),'utf8');
const materialSource=readFileSync(new URL('../webapp/src/games/tiranastreets-november/centralReliefMaterial.ts',import.meta.url),'utf8');
const regionalSource=readFileSync(new URL('../webapp/src/games/tirana-neighbourhood/upperWallRelief.ts',import.meta.url),'utf8');
function shell(b){const shape=new T.Shape(b.p.map(p=>new T.Vector2(p[0],-p[1])));const g=new T.ExtrudeGeometry(shape,{depth:b.h,bevelEnabled:false,steps:1}).rotateX(-Math.PI/2);
 g.setAttribute('color',new T.Uint8BufferAttribute(new Uint8Array(g.attributes.position.count*3).fill(255),3,true));return g;}
function checkAttrs(a,b){assert.deepEqual(Object.keys(a.attributes).sort(),Object.keys(b.attributes).sort());
 assert.equal(a.index,b.index);for(const key of Object.keys(a.attributes)){const x=a.attributes[key],y=b.attributes[key];assert.equal(x.array.constructor,y.array.constructor);assert.equal(x.itemSize,y.itemSize);assert.equal(x.normalized,y.normalized);}}
test('actual source ordinary selected palette retains geometry and packs only existing upper-window grids',()=>{
 let bytes=0,newBytes=0,markedBuildings=0,markedVertices=0;
 const covered=Array(8).fill(0);
 let before=0,after=0;
 const size=g=>Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index?.array.byteLength??0);
 for(const b of WORLD.buildings){if(b.neighbourhood||b.special||!centralReliefPalette(Number(b.id)%8))continue;
  const g=shell(b),copy=g.clone(),p=g.attributes.position,N=g.attributes.normal,c=cityFacadeCharacter(b),eligible=centralAnonymousRoofEligible(b,c),half=c?.halfHeight??.64,ys=eligible?upperWindowCentres(b,4,b.h-Math.max(1,half+.2),3.3):[];
  const count=markCentralRelief(T,g,b,c,ys,half,eligible);const a=g.attributes.centralRelief;const slot=Number(b.id)%8;
  if(count){markedBuildings++;covered[slot]++;}
  markedVertices+=count;
  const added=[3,6,7].includes(slot);
  if(added)newBytes+=a.array.byteLength;else bytes+=a.array.byteLength;
  assert.ok(a.array instanceof Uint16Array&&a.normalized&&a.itemSize===4&&a.count===p.count);
  for(const [key,v] of Object.entries(copy.attributes)){const x=g.getAttribute(key);assert.ok(x.array.length===v.array.length&&x.array.every((q,j)=>q===v.array[j]));}
  const actual=Array.from({length:p.count},(_,j)=>j).filter(j=>a.array[j*4+2]>0);assert.equal(actual.length,count);
  for(let j=0;j<p.count;j++){if(Math.abs(N.getY(j))>.01||!eligible)assert.ok(a.array.slice(j*4,j*4+4).every(x=>x===0));}
  const edges=facadeEdges(b.p).filter(e=>e.length>=6&&e.length<=120);
  for(let i=0;i<p.count;i+=3){if(!a.array[i*4+2])continue;
    const matches=edges.filter(e=>{const {columns}=windowBayDimensions(e.length,c);return columns>0&&[i,i+1,i+2].every(j=>{const dx=p.getX(j)-e.a[0],dz=p.getZ(j)-e.a[1],u=dx*e.ux+dz*e.uz;return N.getX(j)*e.nx+N.getZ(j)*e.nz>.9999&&Math.abs(dx*e.nx+dz*e.nz)<.001&&u>=-.001&&u<=e.length+.001;});});
    assert.equal(matches.length,1);const e=matches[0],{columns,glassWidth}=windowBayDimensions(e.length,c),spacing=ys[1]-ys[0],size=Math.round(255*glassWidth/(e.length/columns))*256+Math.round(255*2*half/spacing);
    for(let j=i;j<i+3;j++){const dx=p.getX(j)-e.a[0],dz=p.getZ(j)-e.a[1],u=Math.max(0,Math.min(1,(dx*e.ux+dz*e.uz)/e.length));assert.deepEqual(Array.from(a.array.slice(j*4,j*4+4)),windowVertex({columns,first:ys[0],spacing,max:ys.length,size},u,p.getY(j)));}
  }
  before+=size(g)-(added?a.array.byteLength:0);
  const expected={...g.attributes};
  g.clearGroups();
  indexCentralWalls(T,g);
  after+=size(g);
  const restored=g.index?g.toNonIndexed():g;
  for(const [key,src] of Object.entries(expected)){
   const actual=restored.attributes[key];
   assert.equal(actual.itemSize,src.itemSize);
   assert.equal(actual.normalized,src.normalized);
   assert.deepEqual(actual.array,src.array);
  }
  if(restored!==g)restored.dispose();
  g.dispose();copy.dispose();
 }
 console.log({markedBuildings,markedVertices,covered,bytes,newBytes,before,after});
 for(const i of [0,2,5,3,6,7])assert.ok(covered[i]>=45);
 assert.ok(newBytes<=448*1024);
 assert.ok(after<=before,'the new grids fit within the previous total byte budget after indexing');
 assert.ok(markedBuildings>100&&markedVertices>1000);assert.ok(bytes<=512*1024,'packed geometry budget, before production owner/roof exclusion');
});
test('mixed marked/unmarked shell and existing roof partition remain merge-compatible; no authored or malformed marking',()=>{
 const b={p:[[0,0],[18,0],[18,14],[0,14]],h:12},c={id:'city-neutral',pitch:3.95,maxGlass:1.46},ys=[4,7.3,10.6],half=.67;
 const a=shell(b),other=shell(b),named=shell(b);assert.equal(markCentralRelief(T,a,b,c,ys,half,true),24);assert.equal(markCentralRelief(T,other,b,c,ys,half,false),0);
 assert.equal(markCentralRelief(T,named,b,c,[4,7.1,10.8],half,true),0);
 checkAttrs(a,other);checkAttrs(a,named);assert.ok(other.attributes.centralRelief.array.every(x=>x===0));assert.ok(named.attributes.centralRelief.array.every(x=>x===0));
 const cap=partitionCentralAnonymousRoof(T,a);assert.ok(cap);assert.equal(cap.roof.attributes.centralRelief,undefined);checkAttrs(cap.shell,other);
 assert.ok(cap.shell.attributes.centralRelief.array.some(x=>x!==0));assert.equal(cap.shell.attributes.centralRelief.count,cap.shell.attributes.position.count);
 const reviewed=shell(b);reviewed.setAttribute('cokoFrontage',new T.Uint8BufferAttribute(new Uint8Array(reviewed.attributes.position.count).fill(1),1,true));assert.equal(markCentralRelief(T,reviewed,b,c,ys,half,true),0);assert.ok(reviewed.attributes.centralRelief.array.every(x=>x===0));
 for(const i of [0,2,5,3,6,7])assert.ok(centralReliefPalette(i));for(const i of [1,4])assert.equal(centralReliefPalette(i),false);
 [a,other,named,cap.shell,cap.roof,reviewed].forEach(g=>g.dispose());
});
test('existing material shader chain, one stable quality uniform, and host draw/ownership rules',()=>{
 const i=regionalSource.indexOf('export const officeUpperReliefGLSL'),a=regionalSource.indexOf('`',i),b=regionalSource.indexOf('`;',a+1);
 const relief=regionalSource.slice(a+1,b);
 const js=materialSource.replace(/^import.*\n/gm,'').replace(/export type CentralReliefQuality=.*\n/,'').replace('export function installCentralRelief(material:MeshStandardMaterial,quality:CentralReliefQuality)','function installCentralRelief(material,quality)');
 const install=new Function('officeUpperReliefGLSL',js+'\nreturn installCentralRelief')(relief);
 const m=new T.MeshStandardMaterial(),q={value:1};let previous=0;m.onBeforeCompile=()=>previous++;m.customProgramCacheKey=()=> 'old-key';
 assert.equal(install(m,q),m);const key=m.customProgramCacheKey(),version=m.version;assert.equal(install(m,q),m);assert.equal(m.customProgramCacheKey(),key);assert.equal(m.version,version);
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <uv_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>\n#include <normal_fragment_maps>'};
 m.onBeforeCompile(shader,{});assert.equal(previous,1);assert.equal(shader.uniforms.centralReliefEnabled,q);
 q.value=0;assert.equal(shader.uniforms.centralReliefEnabled.value,0);assert.equal(m.customProgramCacheKey(),key);assert.equal(m.version,version);
 assert.match(shader.fragmentShader,/if\(centralReliefEnabled>.5&&crows>.5/);assert.match(shader.fragmentShader,/if\(centralReliefActive&&abs\(centralHeightDerivative.x\)/);assert.match(shader.fragmentShader,/centralQ0=dFdx\(-vViewPosition\)/);
 assert.ok(!/texture2D\(|textureGrad\(/.test(shader.fragmentShader),'no new texture sample');m.dispose();
 assert.match(host,/if\(!this.sceneryOnly&&key==='city'&&centralReliefPalette\(paletteIndex\)\)/);
 assert.match(host,/markCentralRelief\(THREE,geo,b,archetype,centralReliefRows\?\?\[\],halfH,roofEligible\)/);
 assert.match(host,/const centres=centralReliefRows\?\?upperWindowCentres/);
 assert.match(host,/if\(!this.sceneryOnly&&key==='city'&&centralReliefPalette\(i\)\)installCentralRelief\(material,this.centralReliefQuality\)/);
 assert.match(host,/this.centralReliefQuality.value=!this.sceneryOnly&&preset!=='battery'\?1:0/);
 assert.match(host,/!INSTITUTION_BUILDING_IDS.has\(String\(b.id\)\)&&!REAL_STOREFRONT_BUILDING_IDS.has\(String\(b.id\)\)/);
 assert.match(host,/!DEDICATED_ACCESS_BUILDING_IDS.has\(String\(b.id\)\)&&centralAnonymousRoofEligible/);
});

test('attribute seams at a shared diagonal are never collapsed, nor are indexed batches processed twice',()=>{
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([0,0,1,1,0,1,0,1,1,1,0,1,1,1,1,0,1,1],3));
 g.setAttribute('normal',new T.Float32BufferAttribute(Array(6).fill([0,0,1]).flat(),3));
 g.setAttribute('color',new T.Uint8BufferAttribute([1,1,1,2,1,1],1,true));
 indexCentralWalls(T,g);
 assert.equal(g.index,null);
 g.attributes.color.array.fill(1);indexCentralWalls(T,g);
 const original=g.index;
 assert.deepEqual(Array.from(original.array),[0,1,2,1,3,2]);
 indexCentralWalls(T,g);
 assert.equal(g.index,original);
 g.dispose();
});
