import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const result = await build({stdin: {contents: `
import assert from 'node:assert/strict';
import * as T from 'three';
import {ReferenceFacades} from './src/games/tirana-city-source/ReferenceFacades';
import {DELIJORGJI_WAY,isDelijorgjiStreetFace} from './src/games/tirana-city-source/DelijorgjiFrontage';
import {facadeEdges} from './src/games/tirana-city-source/sourceCore.mjs';
import {MappedBuildingCells} from './src/games/tirana-neighbourhood/MappedBuildingCells';
import {NEIGHBOURHOOD} from './src/games/tirana-neighbourhood/data.mjs';
import {HERO_IDS} from './src/games/tirana-neighbourhood/assets.mjs';
import {COMPLETED_BUILDING_IDS} from './src/games/tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from './src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {reviewedKavajeFrontage} from './src/games/tirana-street-life/reviewedKavajeFrontage.mjs';
import {WORLD as street} from './src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from './src/games/tiranastreets-november/shared/world.mjs';

for (const [name,world] of Object.entries({street,november})) {
  const host=world.buildings.find(b=>b.id===DELIJORGJI_WAY);
  assert.ok(host);
  const original=JSON.stringify(host.p);
  const edge=facadeEdges(host.p).filter(e=>isDelijorgjiStreetFace(host.id,e));
  assert.equal(edge.length,1);
  const e=edge[0];
  assert.equal(facadeEdges([...host.p].reverse()).filter(e=>isDelijorgjiStreetFace(host.id,e)).length,1);
  assert.ok(!isDelijorgjiStreetFace('another-building',e));
  assert.ok(!isDelijorgjiStreetFace(host.id,{...e,a:[e.a[0]+1,e.a[1]]}));
  const storefronts=reviewedKavajeFrontage(world,[]);
  assert.equal(storefronts.length,1);
  assert.equal(storefronts[0].name,'Elinikon');
  assert.equal(storefronts[0].terrace,false);

  const candidate=new ReferenceFacades(world,new Set([host.id]));
  assert.equal(candidate.group.children.length,1);
  const meshes=candidate.group.children[0].children.filter(m=>m instanceof T.Mesh);
  const brick=meshes.filter(m=>m.material.map instanceof T.DataTexture);
  assert.equal(brick.length,1);
  const pos=brick[0].geometry.getAttribute('position');
  assert.equal(pos.count,6);
  assert.equal(brick[0].material.map.image.width,64);
  for (let i=0;i<pos.count;i++) {
    const x=pos.getX(i)-e.a[0],z=pos.getZ(i)-e.a[1];
    assert.ok(Math.abs(x*e.nx+z*e.nz-.022)<.001);
    assert.ok(x*e.ux+z*e.uz>0 && x*e.ux+z*e.uz<e.length);
    assert.ok(pos.getY(i)>0&&pos.getY(i)<host.h);
  }
  let textureDisposals=0;
  brick[0].material.map.addEventListener('dispose',()=>textureDisposals++);
  const count=meshes.reduce((n,m)=>n+m.geometry.getAttribute('position').count/3,0);
  assert.ok(count<20000, 'target facade triangle budget: '+count);
  const [onlyNeighbor]=world.buildings.filter(b=>b.id==='659792495');
  assert.ok(onlyNeighbor);
  const neighbor=new ReferenceFacades(world,new Set([onlyNeighbor.id]));
  neighbor.group.traverse(obj=>assert.ok(!obj.material?.map?.isDataTexture));
  neighbor.dispose();
  candidate.dispose();
  candidate.dispose();
  assert.equal(textureDisposals,1);
  // The normal game assembly uses streamed neighbourhood shells; the
  // inspector's onlyIds override is not sufficient to exercise that path.
  const mapped=NEIGHBOURHOOD.buildings.find(b=>b.id===host.id);
  assert.ok(mapped);
  assert.ok(!HERO_IDS.has(host.id)&&!COMPLETED_BUILDING_IDS.has(host.id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[host.id]);
  const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
  const cells=new MappedBuildingCells([mapped],wall,glass,false,false);
  const close=cells.build([mapped],true,true);
  const mesh=close.children.find(m=>m.name==='Delijorgji brick frontage');
  assert.ok(mesh&&mesh.material.map.isDataTexture);
  const next=cells.build([mapped],true,true);
  assert.equal(next.children.find(m=>m.name===mesh.name).material,mesh.material);
  assert.ok(!cells.build([onlyNeighbor],true,true).children.some(m=>m.name===mesh.name));
  let liveDisposal=0;
  mesh.material.map.addEventListener('dispose',()=>liveDisposal++);
  for(const group of [close,next])group.traverse(o=>o.geometry?.dispose());
  cells.dispose();cells.dispose();wall.dispose();glass.dispose();
  assert.equal(liveDisposal,1);
  assert.equal(JSON.stringify(host.p),original);
  console.log(JSON.stringify({name,streetFaces:1,shopPreserved:storefronts[0].name,materials:meshes.length,triangles:count,textureDisposals}));
}`,resolveDir:root,loader:'ts'},bundle:true,write:false,format:'esm',platform:'node',logLevel:'warning'});

try {
  await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
