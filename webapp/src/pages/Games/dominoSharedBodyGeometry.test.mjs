// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const source=await readFile(new URL('../../../public/domino-royal-game.js',import.meta.url),'utf8');
const from=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+a.length);if(i<0||j<i)throw Error('source anchor '+a);return source.slice(i,j);};
function fixture(){
 const code=`
 const dimIntensity=v=>v,MODEL_SCALE=.75;
 ${from('const SCALE = MODEL_SCALE * 0.92;','const DOUBLE_END_SHIFT')}
 ${from('const DOMINO_STYLE_OPTIONS = Object.freeze([','const DOMINO_DOT_STYLE_OPTIONS')}
 ${from('function buildDominoMaterial','const getDominoSurfaceTextures')}
 const st=DOMINO_STYLE_OPTIONS[0],porcelainMat=buildDominoMaterial(st.body),pipMat=buildDominoMaterial(st.pip),accentMat=buildDominoMaterial(st.accent);
 const dominoStyleProfile={ringInner:st.accent.ringInner,ringOuter:st.accent.ringOuter,midlineDepth:.01,pipRadius:st.pip.radius??.085,ringEmissiveIntensity:st.accent.ringEmissiveIntensity};
 const SHARED_DOMINO_MATERIALS=new Set([porcelainMat,pipMat,accentMat]);
 let selectedHighlightMaterials=[],selectedHighlightExtras=[],selectedHighlight=null,selectedHighlightHost=null;
 ${from('const DOMINO_BODY_SEGMENTS','let porcelainMat')}
 ${from('function roundedRectAbs','const tableMaterials')}
 ${from('function isValidTile','/* ---------- Game State ---------- */')}
 ${from('function disposeDominoMesh','function clearExistingDominoMeshes')}
 ${from('function clearSelectedHighlight','function clearMarkers')}
 return {makeDomino,disposeDominoMesh,applySelectedHighlight,clearSelectedHighlight,sharedDominoGeometry,SHARED_DOMINO_MATERIALS};`;
 return new Function('THREE','RoundedBoxGeometry',code)(THREE,RoundedBoxGeometry);
}
describe('Domino Royal immutable shared tile body',()=>{
 it('28 exact bodies use one geometry, retain individual transforms and survive selected tile teardown',()=>{
  const f=fixture(),tiles=[],geos=new Set(),positions=[];
  for(let a=0;a<7;a++)for(let b=a;b<7;b++){
   const mesh=f.makeDomino(a,b,{flat:(a+b)%2===0,faceUp:(a+b)%3!==0,preserveOrder:true});
   mesh.position.set(a*.19,.04,b*.25);mesh.rotation.y=(a+b)*.1;tiles.push(mesh);
   const g=mesh.getObjectByName('dominoBody').geometry;geos.add(g);positions.push(mesh.position.toArray());
  }
  expect(tiles.length).toBe(28);expect(geos.size).toBe(1);
  const [g]=geos;expect(f.sharedDominoGeometry.has(g)).toBe(true);
  const bytes=Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0);
  expect(bytes).toBe(720000);expect(g.attributes.position.count).toBe(22500);
  const original=Buffer.from(g.attributes.position.array.buffer.slice(0));let disposals=0;
  g.addEventListener('dispose',()=>disposals++);
  const survivor=tiles.at(-1),body=survivor.getObjectByName('dominoBody');
  function pick(){survivor.updateMatrixWorld(true);const origin=body.localToWorld(new THREE.Vector3(0,0,.8));const target=body.localToWorld(new THREE.Vector3(0,0,0));return new THREE.Raycaster(origin,target.sub(origin).normalize()).intersectObject(body,false).map(x=>[x.distance,x.faceIndex,x.point.toArray()]);}
  const initial=pick();expect(initial.length).toBeGreaterThan(0);
  for(const m of tiles.slice(0,-1)){f.applySelectedHighlight(m);f.clearSelectedHighlight();f.disposeDominoMesh(m);}
  expect(disposals).toBe(0);expect(pick()).toEqual(initial);
  expect(Buffer.compare(Buffer.from(g.attributes.position.array.buffer),original)).toBe(0);
  expect(survivor.position.toArray()).toEqual(positions.at(-1));
  f.disposeDominoMesh(survivor);expect(disposals).toBe(0);
  for(const x of f.sharedDominoGeometry)x.dispose();expect(disposals).toBe(1);
  for(const m of f.SHARED_DOMINO_MATERIALS)m.dispose();
 });
});
