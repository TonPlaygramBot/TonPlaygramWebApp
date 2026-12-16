import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as streets} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {TRACKS,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {trackSurface} from '../webapp/src/games/kartroyale/tyreBarrierCore.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {bounds,spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {wallWorldMask,wallSegmentDistance} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialReturnData.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../webapp/src/games/tirana-environment/yardInfillData.mjs';

// Test the shipped, decoded coordinates independently of the placement planner.
// Index whole spans so a long wall crossing an obstacle between cells is tested.
const additions=YARD_INFILL_ROWS.map(([x,z,u,v,,,gate,seed],id)=>({a:[x,z],b:[u,v],gate,seed,id}));
const near=spatialIndex(additions,({a,b})=>bounds([a,b]),12);
function candidates(a,b,pad){
  return near((a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))/2+pad);
}
function checkGap(edge,a,b,pad,obstacle){
  const gap=wallSegmentDistance(edge.a,edge.b,a,b);
  if(!(gap+1e-8>=pad))assert.fail(`Infill row ${edge.id} of yard ${edge.seed} has ${gap} m to ${obstacle}, expected ≥ ${pad} m`);
}

test('released infill leaves existing gates, neighbouring yards and mapped walls clear',()=>{
  assert.ok(additions.length>0);
  const gates=new Set();
  function checkYard(a,b,gate,seed,id=-1){
    if(gate){
      assert.ok(!gates.has(seed),`Second entrance for yard ${seed}`);
      gates.add(seed);
    }
    for(const edge of candidates(a,b,.55)){
      // A return can join its own frontage. Test each unrelated pair once.
      if(edge.id>id&&edge.seed!==seed)checkGap(edge,a,b,.55,`yard ${seed}`);
    }
  }
  for(const [x,z,u,v,,,gate,seed] of RESIDENTIAL_YARD_ROWS)checkYard([x,z],[u,v],gate,seed);
  for(const {a,b,gate,seed,id} of additions)checkYard(a,b,gate,seed,id);
  for(const rows of [CLIPPED_WALL_PANELS,ORDINARY_BOUNDARY_PANELS,RESIDENTIAL_AREA_BOUNDARY_PANELS,
    RESIDENTIAL_FRONTAGE_PANELS,RESIDENTIAL_RETURN_PANELS]){
    for(const [way,,x,z,u,v] of rows){
      const a=[x,z],b=[u,v];
      for(const edge of candidates(a,b,.55))checkGap(edge,a,b,.55,`mapped way ${way}`);
    }
  }
});

test('both city worlds keep infill off buildings, water, footways and street margins',()=>{
  for(const [mode,world] of [['Tirana 27',streets],['Racing',racing]]){
    const clear=wallWorldMask(world);
    for(const {id,a,b} of additions){
      assert.ok(clear(a,b,.40),`${mode} world mask rejected infill row ${id}`);
    }
    for(const r of world.roads){
      if(r.tunnel||!(r.w>0))continue;
      const pad=r.w/2+(r.walk ? .9 : 2.32);
      for(const edge of candidates(r.a,r.b,pad))checkGap(edge,r.a,r.b,pad,`${mode} road ${r.name||r.id||r.a}`);
    }
  }
});

test('all stock circuits leave room for infill, including the closing bend and gate trim',()=>{
  assert.ok(TRACKS.length>=20);
  for(const {id} of TRACKS){
    const track=makeTrack(id),exclude=ribbonExclusion(track);
    const close=new Set();
    // The predicate checks both the variable-width centreline and rendered
    // triangles. Cover their bounds including 1 m of runoff and gate trim.
    const add=(a,b,pad)=>{for(const edge of candidates(a,b,pad+2.5))close.add(edge);};
    const points=track.points;
    for(const [i,a] of points.entries()){
      const b=points[(i+1)%points.length];
      add([a.x,a.z],[b.x,b.z],Math.max(a.width||track.width,b.width||track.width)/2);
    }
    for(const tri of trackSurface(track).triangles){
      const [x,z,u,v]=bounds(tri);
      add([x,z],[u,v],0);
    }
    for(const edge of close){
      const {a,b,gate}=edge,dx=b[0]-a[0],dz=b[1]-a[1];
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.65));
      for(let i=0;i<=steps;i++){
        if(exclude(a[0]+dx*i/steps,a[1]+dz*i/steps,gate?1.36:.7))
          assert.fail(`Infill row ${edge.id} intersects the ${id} racing ribbon`);
      }
    }
  }
});

test('folded mapped gates keep both pavements clear and the whole opening clear of courses and neighbouring walls',async()=>{
  const {MAPPED_YARD_GATES}=await import('../webapp/src/games/tirana-environment/mappedYardGates.mjs');
  const {BOUNDARY_EXTENSIONS}=await import('../webapp/src/games/tirana-environment/mappedBoundaryExtensions.mjs');
  const {BOUNDARY_INFILL}=await import('../webapp/src/games/tirana-environment/mappedBoundaryInfill.mjs');
  const {PITCH_FENCES}=await import('../webapp/src/games/tirana-environment/mappedPitchFences.mjs');
  const {COURTYARD_PANELS}=await import('../webapp/src/games/tirana-environment/mappedCourtyardPanels.mjs');
  const barriers=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,
    ...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS,...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL,
    ...PITCH_FENCES,...COURTYARD_PANELS];
  const worlds=[streets,racing].map(world=>({
    mask:wallWorldMask(world),
    roads:spatialIndex(world.roads.filter(r=>!r.tunnel&&r.w>0),r=>bounds([r.a,r.b]))
  }));
  const ribbons=TRACKS.map(t=>ribbonExclusion(makeTrack(t.id)));
  for(const [x,z,u,v,,,width,seed] of MAPPED_YARD_GATES){
    const a=[x,z],b=[u,v],len=Math.hypot(x-u,z-v);
    const at=t=>[x+(u-x)*t,z+(v-z)*t];
    const flank=(len-width)/2/len;
    for(const {mask,roads} of worlds){
      for(const [p,q] of [[a,at(flank)],[at(1-flank),b]]){
        assert.ok(mask(p,q,.4),String(seed));
        for(const r of roads(...p,32)){
          const pad=r.w/2+(r.walk ? .9 : 2.32);
          assert.ok(wallSegmentDistance(p,q,r.a,r.b)>=pad,`${seed} on ${r.id}`);
        }
      }
    }
    for(const [way,,ax,az,bx,bz] of barriers)
      assert.ok(wallSegmentDistance(a,b,[ax,az],[bx,bz])>=.9,`${seed} overlaps ${way}`);
    for(const edge of candidates(a,b,3))checkGap(edge,a,b,edge.gate?3:.9,`mapped gate ${seed}`);
    const n=Math.ceil(len);
    for(let i=0;i<=n;i++)assert.ok(!ribbons.some(hit=>hit(...at(i/n),1.36)),String(seed));
  }
});
