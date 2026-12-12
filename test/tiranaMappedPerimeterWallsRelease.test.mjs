import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD as STREETS_WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as RACING_WORLD} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {TRACKS,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {buildWallCells,wallSegmentDistance,wallWorldMask} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';

const walls=(world,exclude)=>[...buildWallCells(CLIPPED_WALL_PANELS,world,exclude,{preclipped:true}).values()].flat();
const source=(path)=>readFileSync(new URL('../webapp/src/games/'+path,import.meta.url),'utf8');

test('the active November Streets and Racing game renderers both mount the shared wall layer',()=>{
  assert.match(source('tiranastreets-november/renderer.ts'),/attachEnhancements\(this\.scene/);
  assert.match(source('kartroyale/tiranaScenery.ts'),/new TiranaCityScene\(true,\s*freeRoam\?undefined:track,\s*true,\s*nightBoulevard\)/);
  const scene=source('tiranastreets/TiranaCityScene.ts');
  assert.match(scene,/new WorldEnhancements\(\{ profile: 'fps', track,/);
  const enhanced=source('tirana-expansion/WorldEnhancements.ts');
  for(const hook of [/new MappedPerimeterWalls\(groundWorld,options\)/,/this\.perimeterWalls\.group/,/this\.perimeterWalls\.update\(viewer,battery\)/,/this\.perimeterWalls\.dispose\(\)/]) assert.match(enhanced,hook);
  assert.match(enhanced,/this\.streetKioskPilot\.group/);
});

test('both active map snapshots preserve the shortlisted spans; all active circuits clear them continuously',()=>{
  assert.notEqual(STREETS_WORLD,RACING_WORLD);
  assert.ok(TRACKS.length>0);
  for(const world of [STREETS_WORLD,RACING_WORLD]){
    const layout=walls(world), clear=wallWorldMask(world);
    assert.deepEqual(layout.length,CLIPPED_WALL_PANELS.length);
    for(const p of layout) assert.ok(clear(p.a,p.b,p.depth+.055));
  }
  let minimum=Infinity;
  for(const {id} of TRACKS){
    const course=makeTrack(id),pts=course.points;
    for(const p of walls(RACING_WORLD,ribbonExclusion(course)))for(let i=0;i<pts.length;i++){
      const h=pts[i],j=pts[(i+1)%pts.length];
      const clearance=wallSegmentDistance(p.a,p.b,[h.x,h.z],[j.x,j.z])-Math.max(h.width,j.width)/2-(p.depth+.055)/2;
      assert.ok(clearance>=.7,id+': retained coping inside race clearance');
      minimum=Math.min(minimum,clearance);
    }
  }
  assert.ok(Number.isFinite(minimum));
  console.log(`${TRACKS.length} active courses; minimum continuous clearance ${minimum.toFixed(3)}m`);
});
