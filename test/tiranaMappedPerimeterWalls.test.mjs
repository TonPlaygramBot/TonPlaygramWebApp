import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as RACING_WORLD} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {WALL_PANELS,WALL_SOURCE} from '../webapp/src/games/tirana-environment/mappedPerimeterWallData.mjs';
import {buildWallCells,wallSegmentDistance,wallVisibleKeys,wallWorldMask} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';

const city={roads:[],buildings:[],water:[]};
const row=(a,b,id=1)=>[id,0,...a,...b,1.4,.24,'masonry',false];
const panels=cells=>[...cells.values()].flat();

test('source snapshot distinguishes mapped ways, residential candidates and panels',()=>{
  assert.equal(WALL_SOURCE.mappedWays,270);
  assert.equal(WALL_SOURCE.selectedWays,77);
  assert.equal(WALL_SOURCE.mappedHeightTags,13);
  assert.equal(WALL_PANELS.length,739);
  assert.equal(new Set(WALL_PANELS.map(r=>r[0])).size,WALL_SOURCE.selectedWays);
  assert.ok(WALL_PANELS.every(([id,p,ax,az,bx,bz,h,d])=>
    [id,p,ax,az,bx,bz,h,d].every(Number.isFinite)&&Math.hypot(ax-bx,az-bz)<=8.02));
});

test('continuous safety cuts crossings and keeps only disjoint source-aligned tails',()=>{
  const source=[row([-3,0],[3,0]),row([-3,4],[3,4],2)];
  const world={...city,roads:[{a:[0,-2],b:[0,2],w:.8,walk:true}]};
  const safe=panels(buildWallCells(source,world));
  assert.deepEqual(safe.map(p=>p.id),[1,1,2]);
  assert.ok(safe.filter(p=>p.id===1).every(p=>p.a[1]===0&&p.b[1]===0&&p.a[0]*p.b[0]>0));
  assert.ok(safe.every(p=>wallWorldMask(world)(p.a,p.b,p.depth+.055)));
  assert.equal(wallSegmentDistance([-3,0],[3,0],[0,-2],[0,2]),0);
});

test('preserves vehicle and footpath gaps, avoids buildings and keeps real courtyards',()=>{
  const world={...city,roads:[{a:[-10,5],b:[10,5],w:3}],
    buildings:[{p:[[-2,-1],[2,-1],[2,2],[-2,2]],holes:[[[-1.5,-.8],[1.5,-.8],[1.5,1.8],[-1.5,1.8]]]}]};
  const source=[row([-4,0],[4,0]),row([-.8,0],[.8,0],2),row([-4,4],[4,4],3),row([7,-4],[7,1],4)];
  const safe=panels(buildWallCells(source,world));
  assert.ok(safe.some(p=>p.id===2)&&safe.some(p=>p.id===4));
  assert.ok(safe.every(p=>p.id!==3&&wallWorldMask(world)(p.a,p.b,p.depth+.055)));
  assert.ok(safe.filter(p=>p.id===1).every(p=>p.len<8));
});

test('keeps separately authored openings in the geometry and dedupes reverse lines',()=>{
  const source=[row([-5,0],[-1.6,0]),row([1.6,0],[5,0]),row([5,0],[1.6,0],2)];
  const walls=panels(buildWallCells(source,city));
  assert.equal(walls.length,2);
  assert.ok(walls.every(p=>p.a[0]<=-1.6&&p.b[0]<=-1.6||p.a[0]>=1.6&&p.b[0]>=1.6));
});

test('Racing excludes the actual closed ribbon, including its closing edge',()=>{
  const track={width:4,points:[[0,0],[40,0],[40,40],[0,40]]};
  const source=[row([-3,20],[3,20]),row([-9,20],[-4,20],2)];
  assert.deepEqual(panels(buildWallCells(source,city,ribbonExclusion(track))).map(p=>p.id),[2]);
});

test('both game modes use the unchanged shared city and render fewer than the source candidate count',()=>{
  assert.equal(WORLD,RACING_WORLD);
  const result=buildWallCells(WALL_PANELS,WORLD),walls=panels(result),ways=new Set(walls.map(p=>p.id));
  assert.ok(walls.length>301&&walls.length<WALL_PANELS.length);
  assert.ok(ways.size>47&&ways.size<=WALL_SOURCE.selectedWays);
  assert.ok(walls.every(p=>wallWorldMask(WORLD)(p.a,p.b,p.depth+.055)));
  const sourceByWay=new Map();
  for(const row of WALL_PANELS){if(!sourceByWay.has(row[0]))sourceByWay.set(row[0],[]);sourceByWay.get(row[0]).push(row);}
  assert.ok(walls.every(p=>sourceByWay.get(p.id).some(([, , ax,az,bx,bz])=>
    [p.a,p.b].every(v=>wallSegmentDistance(v,v,[ax,az],[bx,bz])<1e-7))));
  assert.ok(result.size>20);
  for(const p of walls) assert.ok(wallVisibleKeys(p.x,p.z,8).includes(`${Math.floor(p.x/72)}:${Math.floor(p.z/72)}`));
  console.log(`Renderable after shared road/path/building/water mask: ${walls.length} panels, ${ways.size} source ways, ${result.size} cells`);
});

test('road clearance includes the coping and leaves short unsafe scraps out',()=>{
  const world={...city,roads:[{a:[-10,0],b:[10,0],w:.8,walk:true}]};
  const source=[row([-2,1.045],[2,1.045]),row([-2,1.2],[2,1.2],2)];
  assert.deepEqual(panels(buildWallCells(source,world)).map(p=>p.id),[2]);
});

test('recovered reverse duplicate rows cannot render twice across a real mapped water gap',()=>{
  const world={...city,water:[{line:[[0,-10],[0,10]],width:1}]};
  const source=[row([-4,0],[4,0]),row([4,0],[-4,0],2)];
  const found=panels(buildWallCells(source,world));
  assert.deepEqual(found.map(p=>p.id),[1,1]);
  assert.ok(found.every(p=>p.a[0]*p.b[0]>0&&wallWorldMask(world)(p.a,p.b,p.depth+.055)));
});

test('checked-in shortlist regenerates exactly and runtime checks current scene clearances',()=>{
  const result=panels(buildWallCells(WALL_PANELS,WORLD));
  const fixed=v=>Number(v.toFixed(6));
  assert.deepEqual(CLIPPED_WALL_PANELS,result.map(p=>[p.id,p.edgeIndex,...p.a.map(fixed),...p.b.map(fixed),p.height,p.depth,p.style,p.surveyedHeight]));
  const preclipped=panels(buildWallCells(CLIPPED_WALL_PANELS,WORLD,undefined,{preclipped:true}));
  assert.equal(preclipped.length,CLIPPED_WALL_PANELS.length);
  const world={...city,roads:[{a:[0,-2],b:[0,2],w:.8,walk:true}]};
  assert.equal(panels(buildWallCells([row([-3,0],[3,0])],world,undefined,{preclipped:true})).length,0);
});
