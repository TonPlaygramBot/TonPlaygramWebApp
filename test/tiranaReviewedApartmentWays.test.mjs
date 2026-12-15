import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {URBAN_RACE_ROUTES} from '../webapp/src/games/kartroyale/urban-race-routes.mjs';
import {REVIEWED_APARTMENT_WAYS as added} from '../webapp/src/games/tirana-city-source/reviewedApartmentWays.mjs';
import {AGED_HOUSING_IDS} from '../webapp/src/games/tirana-city-source/housingRegistry.mjs';
import {inside,bounds,spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {wallSegmentDistance} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../webapp/src/games/tirana-environment/yardInfillData.mjs';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialReturnData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../webapp/src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../webapp/src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';

import {REVIEWED_ROOF_SITES as compact} from '../webapp/src/games/tirana-city-source/reviewedRoofSites.mjs';
import {REVIEWED_WORK_SITES as works} from '../webapp/src/games/tirana-neighbourhood/reviewedWorkSites.mjs';
import {frontage} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {BOUNDARY_INFILL} from '../webapp/src/games/tirana-environment/mappedBoundaryInfill.mjs';
import {BOUNDARY_EXTENSIONS} from '../webapp/src/games/tirana-environment/mappedBoundaryExtensions.mjs';
import {wallWindowProjection} from '../webapp/src/games/tirana-neighbourhood/wallWindows.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';

const reviewed=[...added,...compact,...works];
const edges=p=>p.map((q,i)=>[q,p[(i+1)%p.length]]);
function distanceToEdge(p,a,b){
  if(inside(...a,p)||inside(...b,p))return 0;
  return Math.min(...edges(p).map(([c,d])=>wallSegmentDistance(a,b,c,d)));
}
function distanceToRing(p,q){
  if(inside(...p[0],q))return 0;
  return Math.min(...edges(q).map(([c,d])=>distanceToEdge(p,c,d)));
}

test('construction uses each work footprint once, with street-facing trim and no inferred storeys',()=>{
  assert.deepEqual(works.map(b=>b.id),['1567931236','1568006555','1572364113','1572445870','1576453673','1576453674']);
  for(const b of works){
    for(const world of [streets,november,racing]){
      assert.deepEqual(world.buildings.filter(other=>other.id===b.id),[b]);
      assert.equal(world.buildings.some(other=>other.id===b.constructionArea),false);
    }
    assert.deepEqual(b.tags,{building:'construction'});
    assert.equal(b.heightSource,'visual_estimate');
    assert.equal(b.levels,undefined);
    assert.equal(b.p[b.gateEdge],frontage({footprint:b.p},november.roads).a);
    const [x,z,u,v]=bounds(b.p);
    for(const tree of CANOPY_TREES){
      if(tree.x<x-1||tree.x>u+1||tree.z<z-1||tree.z>v+1)continue;
      const point=[tree.x,tree.z];
      assert.ok(distanceToEdge(b.p,point,point)>=1,b.id);
    }
  }
});

test('each world includes the three source contours once with strictly visual height estimates',()=>{
  assert.deepEqual(added.map(b=>[b.id,b.sourceVersion,b.p.length]),[
    ['1573773758',1,5],['1576298693',1,7],['1576453334',2,9]
  ]);
  for(const b of added){
    for(const world of [streets,november,racing]){
      assert.deepEqual(world.buildings.filter(other=>other.id===b.id),[b]);
    }
    assert.deepEqual(b.tags,{building:'apartments'});
    assert.equal(b.heightSource,'visual_estimate');
    assert.equal(AGED_HOUSING_IDS.has(b.id),false,'a neighbouring height must not add inferred 1945–1990 details');
    assert.equal(b.levels,undefined);
    const levels=november.buildings.filter(a=>a.tags?.building==='apartments'&&+a.tags['building:levels']>0)
      .map(a=>[distanceToRing(b.p,a.p),+a.tags['building:levels']])
      .filter(([distance])=>distance<=225).sort(([a],[b])=>a-b).slice(0,5).map(([,level])=>level);
    assert.equal(levels.length,5);
    assert.ok(Math.abs(levels.sort((a,b)=>a-b)[2]*3.2-b.h)<1e-6);
  }
});

test('compact roof sites retain their source rows and use a local scale without assigning storeys',()=>{
  assert.deepEqual(compact.map(b=>b.sourceRow),[
    174864,91659,216173,115711,134561,33841,138055,143559,229006,192397,132270,204358,
    97549,24462,186735,146222,171287,217407,116914,141578
  ]);
  const nearby=spatialIndex(november.buildings.filter(a=>
    ['yes','house','detached','residential','villa'].includes(a.tags?.building)&&
    +a.tags?.['building:levels']>0&&!a.part&&!a.name&&a.h<=12.81),a=>bounds(a.p));
  const trees=spatialIndex(CANOPY_TREES,t=>[t.x,t.z,t.x,t.z]);
  for(const b of compact){
    const {p,id}=b;
    for(const world of [streets,november,racing]){
      assert.deepEqual(world.buildings.filter(other=>other.id===id),[b]);
    }
    assert.equal(b.heightSource,'visual_estimate');
    assert.equal(AGED_HOUSING_IDS.has(id),false);
    assert.equal(b.levels,undefined);
    assert.deepEqual(b.tags,{building:'yes'});
    const longest=Math.max(...edges(p).map(([[a,b],[c,d]])=>Math.hypot(a-c,b-d)));
    assert.ok(wallWindowProjection(b,[{y:1.6,height:1.65}],longest)?.columns>0,id);
    const [x,z,u,v]=bounds(p);
    const levels=nearby(x,z,135).map(a=>[distanceToRing(p,a.p),+a.tags['building:levels']])
      .filter(([distance])=>distance<=110).sort(([a],[b])=>a-b).slice(0,5).map(([,level])=>level);
    assert.equal(levels.length,5,id);
    assert.ok(Math.abs(levels.sort((a,b)=>a-b)[2]*3.2-b.h)<1e-6,id);
    for(const tree of trees(x,z,Math.max(u-x,v-z)+2)){
      const trunk=[tree.x,tree.z];
      assert.ok(distanceToEdge(p,trunk,trunk)>=1,id);
    }
  }
});

test('eastern sites retain the source position, ring and scale around Njësia 2',()=>{
  for(const [row,x,z,area] of [
    [97549,1124,124,102],[24462,1442,212,105],[186735,1733,167,159],[146222,1874,220,173],
    [171287,1951,1148,172],[217407,2075,961,123],[116914,2233,1140,136],[141578,2438,1038,123]
  ]){
    const site=compact.find(b=>b.sourceRow===row);
    assert.equal(site.sourceTile,'120233322');
    const {p}=site;
    assert.equal(Math.round(p.reduce((sum,v)=>sum+v[0],0)/p.length),x);
    assert.equal(Math.round(p.reduce((sum,v)=>sum+v[1],0)/p.length),z);
    assert.equal(Math.round(Math.abs(edges(p).reduce((s,[[a,b],[c,d]])=>s+a*d-b*c,0))/2),area);
    assert.equal(new Set(p.map(q=>q.join(','))).size,p.length);
  }
});

test('reviewed footprints clear existing buildings, streets, paths, water, parks and all urban circuits',()=>{
  const near=(items,geometry)=>spatialIndex(items,r=>bounds(geometry(r)));
  const buildings=near(november.buildings,b=>b.p);
  const roads=near(november.roads,r=>[r.a,r.b]);
  const surfaces=[...november.parks,...november.areas,...november.water.filter(Array.isArray),
    ...november.waterAreas.flatMap(a=>a.polygons.map(p=>p.outer))];
  for(const {p,id} of reviewed){
    const [x,z,u,v]=bounds(p),box=[x,z,Math.max(u-x,v-z)+30];
    for(const b of buildings(...box))if(b.id!==id)assert.ok(distanceToRing(p,b.p)>=3.5,b.id);
    for(const r of roads(...box))assert.ok(distanceToEdge(p,r.a,r.b)>=Math.max(8,r.w/2+5),r.name);
    for(const shape of surfaces)assert.ok(distanceToRing(p,shape)>0);
    for(const {line,width} of november.water.filter(w=>w.line)){
      for(let i=1;i<line.length;i++)assert.ok(distanceToEdge(p,line[i-1],line[i])>(width??4)/2);
    }
    for(const track of URBAN_RACE_ROUTES){
      for(const [a,b] of edges(track.points))assert.ok(distanceToEdge(p,a,b)>=15,track.id);
    }
  }
});

test('new contours stay clear of yard entrances, railings and boundary panels',()=>{
  const mapped=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,
    ...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS,...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL];
  const rows=[...RESIDENTIAL_YARD_ROWS,...YARD_INFILL_ROWS,...mapped.map(row=>row.slice(2))];
  for(const {p,id} of reviewed){
    const [x,z,u,v]=bounds(p);
    for(const [a,b,c,d] of rows){
      if(Math.max(a,c)<x-2||Math.min(a,c)>u+2||Math.max(b,d)<z-2||Math.min(b,d)>v+2)continue;
      assert.ok(distanceToEdge(p,[a,b],[c,d])>=2,id);
    }
  }
});
