import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {kavajaRackPlacements,KAVAJA_RACK_SHAPES,KAVAJA_RACK_POINTS,rackPoint,rackIntersectsSegment} from '../webapp/src/games/tirana-environment/kavajaRacks.mjs';

test('four source racks around Kavaja/Delijorgji fit without moving their OSM points',()=>{
 const sites=kavajaRackPlacements(WORLD,CANOPY_TREES);
 assert.deepEqual(sites.map(s=>s.id),['node/10962468217','node/10996315863','node/10998389239','node/11516238289']);
 assert.equal(sites.reduce((n,s)=>n+s.count,0),30);
 for(const s of sites){
  const raw=KAVAJA_RACK_POINTS.find(p=>'node/'+p[0]===s.id);
  assert.deepEqual({x:s.x,z:s.z},rackPoint(raw[1],raw[2],WORLD.origin));
  assert.equal(s.capacity,Number(raw[4]));
  assert.ok(WORLD.roads.every(r=>r.tunnel||!rackIntersectsSegment(s,r.a,r.b,r.w/2+(r.walk?.27:.48))));
 }
});

test('the race-clearance callback, a new path/building or a close tree omits the entire site',()=>{
 const before=kavajaRackPlacements(WORLD,CANOPY_TREES);
 const clipped=before[0];
 assert.deepEqual(kavajaRackPlacements(WORLD,CANOPY_TREES,(x,z,r)=>x===clipped.x&&z===clipped.z&&r>clipped.radius),before.slice(1));
 const {x,z}=clipped,bump={a:[x-4,z],b:[x+4,z],w:2,walk:true};
 assert.deepEqual(kavajaRackPlacements({...WORLD,roads:[...WORLD.roads,bump]},CANOPY_TREES),before.slice(1));
 assert.deepEqual(kavajaRackPlacements({...WORLD,buildings:[...WORLD.buildings,{p:[[x-1,z-1],[x+1,z-1],[x+1,z+1],[x-1,z+1]]}]},CANOPY_TREES),before.slice(1));
 assert.deepEqual(kavajaRackPlacements(WORLD,[...CANOPY_TREES,{x,z}]),before.slice(1));
});

test('the local glTF has two named meshes, measured envelope fit and modest geometry',async()=>{
 if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class ProgressEvent extends Event{};
 const asset=await readFile(new URL('../webapp/public/assets/tirana-streets/city-realism/kavaja-bike-parking.gltf',import.meta.url),'utf8');
 assert.ok(asset.length<14000);
 const source=await new GLTFLoader().parseAsync(asset,'');
 const meshes=[['stand','stands'],['wheel_loop','wall_loops']].map(([name,kind])=>{
  const m=source.scene.getObjectByName(name);
  assert.ok(m?.isMesh);
  const b=new T.Box3().setFromObject(m),s=KAVAJA_RACK_SHAPES[kind];
  assert.ok(b.min.x>=-s.halfWidth&&b.max.x<=s.halfWidth&&b.min.z>=-s.halfDepth&&b.max.z<=s.halfDepth);
  assert.ok(b.min.y>=-.001&&b.max.y<.9);
  assert.ok(m.geometry.index.count/3<230);
  return m;
 });
 assert.equal(meshes[0].material,meshes[1].material);
});
