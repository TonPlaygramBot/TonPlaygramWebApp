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
import {RESIDENTIAL_RETURN_SOURCE as returns,RESIDENTIAL_RETURN_PANELS as extra} from '../webapp/src/games/tirana-environment/mappedResidentialReturnData.mjs';
import {PITCH_FENCES} from '../webapp/src/games/tirana-environment/mappedPitchFences.mjs';
import {COURTS} from '../webapp/src/games/tirana-environment/courtSites.mjs';
import {buildWallCells,wallSegmentDistance} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import {BOUNDARY_INFILL} from '../webapp/src/games/tirana-environment/mappedBoundaryInfill.mjs';
import {BOUNDARY_EXTENSIONS} from '../webapp/src/games/tirana-environment/mappedBoundaryExtensions.mjs';
import {YARD_ENCLOSURES,YARD_HEDGES,YARD_OPENINGS} from '../webapp/src/games/tirana-environment/mappedYardEnclosures.mjs';
import {YARD_INFILL_ROWS} from '../webapp/src/games/tirana-environment/yardInfillData.mjs';
import {bounds,spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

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

test('additional mapped returns preserve earlier way finishes and the combined streaming budgets',()=>{
  const earlier=[...previous,...rows], combined=cells([...earlier,...extra],streets);
  assert.equal(extra.length,150);
  assert.equal(total(combined),1595);
  assert.equal(returns.testedRaceRoutes,TRACKS.length);
  assert.equal(returns.sha256,source.sha256);
  assert.equal(returns.streamCells,cells(extra,streets).size);
  assert.ok(total(combined)<=returns.limits.cityTotal);
  const styles=new Map(earlier.map(r=>[r[0],r[8]])), additionalWays=new Set();
  let length=0,estimated=0;
  const prior=cells(earlier,streets);
  // A legacy cell was already above the current ceiling. No additional
  // geometry may be appended there or in any other full cell.
  for(const [key,list] of combined){
    const before=prior.get(key)?.length??0;
    assert.ok(list.length<=Math.max(returns.limits.perCell,before));
  }
  for(const panel of [...cells(extra,streets).values()].flat()){
    assert.ok(!conflictsWithExisting(panel.a,panel.b,panel.depth,earlier));
    if(styles.has(panel.id))assert.equal(panel.style,styles.get(panel.id));
    else additionalWays.add(panel.id);
    if(returns.estimatedPickets.ways.includes(panel.id)){
      assert.equal(panel.style,'metal-rail');
      assert.equal(panel.surveyedHeight,false);
      estimated++;
    }
    length+=panel.len;
  }
  assert.equal(estimated,returns.estimatedPickets.panels);
  assert.equal(additionalWays.size,returns.additionalWays);
  assert.equal(Math.round(length*100)/100,returns.renderedLength);
});

test('corroborated extensions clear infill gates and preserve existing panels and streaming budgets',()=>{
  const earlier=[...previous,...rows,...extra],prior=cells(earlier,streets);
  const all=[...earlier,...BOUNDARY_EXTENSIONS],merged=cells(all,streets);
  assert.equal(total(merged),1595+190);
  assert.ok(total(merged)<=returns.limits.cityTotal);
  for(const [key,list] of merged)assert.ok(list.length<=Math.max(returns.limits.perCell,prior.get(key)?.length??0));
  const near=spatialIndex(YARD_INFILL_ROWS,r=>bounds([r.slice(0,2),r.slice(2,4)]));
  const old=new Map(earlier.map(r=>[r[0],r])),ids=new Set();
  let metres=0;
  for(const p of [...cells(BOUNDARY_EXTENSIONS,streets).values()].flat()){
    ids.add(p.id);
    metres+=p.len;
    assert.equal(conflictsWithExisting(p.a,p.b,p.depth,earlier),false);
    const r=old.get(p.id);
    if(r){
      assert.equal(p.height,r[6]);
      // This wire-mesh source row was reclassified at render time.
      assert.equal(p.style,p.id===1184247133?'metal-rail':r[8]);
    }
    for(const y of near(p.x,p.z,p.len/2+4)){
      const distance=wallSegmentDistance(p.a,p.b,y.slice(0,2),y.slice(2,4));
      assert.ok(distance>=(y[6]?3:.9)+(p.depth+.055)/2);
    }
  }
  assert.deepEqual([ids.size,[...ids].filter(id=>!old.has(id)).length,metres.toFixed(2)],[31,16,'1273.55']);
});

test('verified infill keeps older spans, corner clearances and gate approaches intact',()=>{
  const earlier=[...previous,...rows,...extra,...BOUNDARY_EXTENSIONS];
  const prior=cells(earlier,streets),merged=cells([...earlier,...BOUNDARY_INFILL],streets);
  assert.equal(total(merged),1595+190+149);
  assert.ok(total(merged)<=returns.limits.cityTotal);
  for(const [key,list] of merged)assert.ok(list.length<=Math.max(returns.limits.perCell,prior.get(key)?.length??0));
  const near=spatialIndex(YARD_INFILL_ROWS,r=>bounds([r.slice(0,2),r.slice(2,4)]));
  const ids=new Set();
  let length=0,local=0;
  for(const p of [...cells(BOUNDARY_INFILL,streets).values()].flat()){
    assert.equal(conflictsWithExisting(p.a,p.b,p.depth,earlier),false);
    if(Math.hypot(p.x-959.78,p.z-181.98)<800)local++;
    ids.add(p.id);
    length+=p.len;
    for(const y of near(p.x,p.z,p.len/2+4))
      assert.ok(wallSegmentDistance(p.a,p.b,y.slice(0,2),y.slice(2,4))>=(y[6]?3:.9)+(p.depth+.055)/2);
  }
  assert.deepEqual([ids.size,length.toFixed(2),local],[19,'981.46',4]);
});

test('Ali Demi pitch fences stay outside the playing areas, with an open end and all earlier panels retained',()=>{
  const earlier=[...previous,...rows,...extra,...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL];
  const merged=cells([...earlier,...PITCH_FENCES],streets);
  assert.equal(total(merged),1934+34);
  assert.ok(total(merged)<=returns.limits.cityTotal);
  const pitches=cells(PITCH_FENCES,streets);
  assert.equal(pitches.size,4);
  const counts=new Map();
  let length=0;
  for(const [key,list] of pitches){
    assert.ok(merged.get(key).length<=returns.limits.perCell);
    for(const p of list){
      assert.equal(conflictsWithExisting(p.a,p.b,p.depth,earlier),false);
      assert.equal(p.surveyedHeight,false);
      assert.equal(p.style,'wire-mesh');
      assert.ok([0,1,2].includes(p.edgeIndex),'leave the western end open');
      const court=COURTS.find(c=>c.way===p.id);
      assert.equal(court.sport,'soccer');
      const {x,z,w,d,yaw}=court;
      const side=p.edgeIndex!==1;
      // Both endpoints must be beyond the same side of the separately
      // fitted court rectangle. This also clears the nets behind the goals.
      const offsets=[p.a,p.b].map(([a,b])=>side
        ? (a-x)*Math.cos(yaw)-(b-z)*Math.sin(yaw)
        : (a-x)*Math.sin(yaw)+(b-z)*Math.cos(yaw));
      assert.ok(offsets[0]*offsets[1]>0);
      assert.ok(offsets.every(t=>Math.abs(t)>=(side?w:d)/2+p.depth/2));
      counts.set(p.id,(counts.get(p.id)??0)+1);
      length+=p.len;
    }
  }
  assert.deepEqual(counts,new Map([[382264779,17],[1123612795,17]]));
  assert.equal(length.toFixed(2),'233.53');
});

test('frontage stays clear of kiosks, gate aprons, existing railings, pedestrian paths and all racing triangles',()=>{
  const all=[...rows,...extra,...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL,...PITCH_FENCES,...YARD_ENCLOSURES,...YARD_HEDGES];
  const tracks=TRACKS.map(t=>makeTrack(t.id)),clear=fixtureClearance(tracks);
  for(const world of [streets,racing]){
    const panels=[...cells(all,world).values()].flat();
    assert.equal(panels.length,all.length);
    for(const panel of panels)assert.ok(clear(panel),panel.id+' / '+panel.edgeIndex);
  }
  for(const track of tracks){
    assert.equal(total(cells(all,racing,track)),all.length);
    assert.ok(all.every(r=>!stripTouchesTrack(r.slice(2,4),r.slice(4,6),r[7]+.055,track)));
  }
});

test('December yard fences and hedge strips preserve openings and never double a displaced alignment',()=>{
  const earlier=[...previous,...rows,...extra,...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL,...PITCH_FENCES];
  const added=[...YARD_ENCLOSURES,...YARD_HEDGES];
  const prior=cells(earlier,streets),merged=cells([...earlier,...added],streets);
  assert.equal(total(merged),earlier.length+added.length);
  assert.ok(total(merged)<=returns.limits.cityTotal);
  for(const [key,list] of merged)assert.ok(list.length<=Math.max(returns.limits.perCell,prior.get(key)?.length??0));
  assert.ok(YARD_HEDGES.every(r=>r[8]==='hedge'));
  const near=spatialIndex(YARD_INFILL_ROWS,r=>bounds([r.slice(0,2),r.slice(2,4)]));
  const panels=[...cells(added,streets).values()].flat();
  assert.deepEqual([panels.length,new Set(panels.map(p=>p.id)).size,
    panels.reduce((n,p)=>n+p.len,0).toFixed(2)],[106,17,'617.47']);
  const central=panels.filter(p=>Math.hypot(p.x,p.z)<350&&p.style!=='hedge');
  assert.deepEqual([central.length,central.reduce((n,p)=>n+p.len,0).toFixed(2)],[22,'78.91']);
  assert.equal(central.filter(p=>p.surveyedHeight&&p.height===1&&p.style==='metal-rail').length,17);
  for(const p of panels){
    assert.ok(!conflictsWithExisting(p.a,p.b,p.depth,earlier));
    for(const y of near(p.x,p.z,p.len/2+4))
      assert.ok(wallSegmentDistance(p.a,p.b,y.slice(0,2),y.slice(2,4))>=(y[6]?3:.9)+(p.depth+.055)/2);
    const old=earlier.find(r=>r[0]===p.id&&r[1]===p.edgeIndex);
    if(old){
      const [,,x,z,u,v]=old;
      for(const [a,b] of [p.a,p.b])
        assert.ok(Math.abs((a-x)*(v-z)-(b-z)*(u-x))<.011*Math.hypot(u-x,v-z));
    }
  }
  assert.equal(YARD_OPENINGS.length,3);
  const clipped=YARD_OPENINGS.find(r=>r[5]===1184099780);
  assert.ok(Math.hypot(clipped[0]+1103.45994,clipped[1]-1117.129596)<.04);
  assert.equal(clipped[2].toFixed(2),'4.65');
  const all=[...merged.values()].flat();
  for(const [x,z,width,dx,dz,id] of YARD_OPENINGS){
    assert.ok(width>=1.4);
    assert.ok(Math.abs(Math.hypot(dx,dz)-1)<1e-8);
    for(const sign of [-1,1]){
      const u=x+sign*dx*width/2,v=z+sign*dz*width/2;
      assert.ok(all.some(p=>p.id===id&&[p.a,p.b].some(([a,b])=>Math.hypot(a-u,b-v)<.001)));
    }
    assert.ok(all.every(p=>wallSegmentDistance(p.a,p.b,[x,z],[x,z])>=width/2-.001));
  }
});
