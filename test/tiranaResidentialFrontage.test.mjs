import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as streets} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {TRACKS,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {fixtureClearance} from '../webapp/scripts/compile-tirana-residential-frontage.mjs';
import {conflictsWithExisting,stripTouchesTrack} from '../webapp/scripts/compile-tirana-mapped-boundaries.mjs';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_SOURCE as source,RESIDENTIAL_FRONTAGE_PANELS as rows} from '../webapp/src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {buildWallCells} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';

const previous=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS];
const cells=(panels,world,track)=>buildWallCells(panels,world,track&&ribbonExclusion(track),{preclipped:true});
const total=c=>[...c.values()].reduce((n,v)=>n+v.length,0);

test('residential fence styles extend existing ways consistently across all quadrants',()=>{
  assert.equal(previous.length,978);
  assert.equal(rows.length,467);
  assert.equal(source.testedRaceRoutes,TRACKS.length);
  const active=cells(rows,streets),merged=cells([...previous,...rows],streets);
  assert.equal(active.size,source.streamCells);
  assert.equal(total(merged),previous.length+rows.length);
  const oldStyles=new Map(previous.map(r=>[r[0],r[8]]));
  const pickets=new Set(source.estimatedPickets.ways);
  const ways=new Set(),quadrants=new Set();
  let length=0,rails=0;
  for(const [key,panels] of active){
    assert.ok(merged.get(key).length<=source.limits.perCell,key);
    for(const p of panels){
      assert.equal(conflictsWithExisting(p.a,p.b,p.depth,previous),false);
      if(oldStyles.has(p.id))assert.equal(p.style,oldStyles.get(p.id));
      else ways.add(p.id);
      if(pickets.has(p.id)){
        assert.equal(p.style,'metal-rail');
        assert.equal(p.surveyedHeight,false);
        assert.equal(oldStyles.has(p.id),false);
        rails++;
      }
      quadrants.add(Math.sign(p.x)+':'+Math.sign(p.z));
      length+=p.len;
    }
  }
  assert.ok(rails>0);
  assert.equal(rails,source.estimatedPickets.panels);
  assert.equal(ways.size,source.additionalWays);
  assert.equal(quadrants.size,4);
  assert.equal(Math.round(length*100)/100,source.renderedLength);
});

test('frontage stays clear of kiosks, gate aprons, existing railings, pedestrian paths and all racing triangles',()=>{
  const tracks=TRACKS.map(t=>makeTrack(t.id)),clear=fixtureClearance(tracks);
  for(const world of [streets,racing]){
    const panels=[...cells(rows,world).values()].flat();
    assert.equal(panels.length,rows.length);
    for(const panel of panels)assert.ok(clear(panel),panel.id+' / '+panel.edgeIndex);
  }
  for(const track of tracks){
    assert.equal(total(cells(rows,racing,track)),rows.length);
    assert.ok(rows.every(r=>!stripTouchesTrack(r.slice(2,4),r.slice(4,6),r[7]+.055,track)));
  }
});
