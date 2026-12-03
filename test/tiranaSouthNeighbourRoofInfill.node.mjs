import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OSM_SOUTH_NEIGHBOUR_ROOF_INFILL as selected} from '../webapp/src/games/tirana-city-source/osmSouthNeighbourRoofInfill.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {URBAN_RACE_ROUTES} from '../webapp/src/games/kartroyale/urban-race-routes.mjs';

const ids=["1572368042","1572368043","1572368651","1572445880","1572445881","1572445882"];
const edges=points=>points.map((point,i)=>[point,points[(i+1)%points.length]]);
const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function pointDistance(p,a,b){
  const x=b[0]-a[0],y=b[1]-a[1],squared=x*x+y*y;
  const t=squared?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/squared)):0;
  return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);
}
function edgeDistance(a,b,c,d){
  if(turn(a,b,c)*turn(a,b,d)<0&&turn(c,d,a)*turn(c,d,b)<0)return 0;
  return Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b));
}
function inside(p,poly){
  let result=false;
  for(const [a,b] of edges(poly)){
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;
  }
  return result;
}
function clearance(p,a,b){
  if(inside(a,p)||inside(b,p))return 0;
  return Math.min(...edges(p).map(([c,d])=>edgeDistance(a,b,c,d)));
}
function polygonClearance(p,q){
  if(inside(p[0],q))return 0;
  return Math.min(...edges(q).map(([a,b])=>clearance(p,a,b)));
}

test('selected source ways have unique nondegenerate shell rings and disclose height uncertainty',()=>{
  assert.deepEqual(selected.map(({id})=>id),ids);
  assert.equal(selected.filter(({sourceBuildingType})=>sourceBuildingType==='apartments').length,5);
  for(const row of selected){
    assert.equal(row.sourceFootprint,'osm-way:'+row.id);
    assert.equal(row.p.length,4);
    assert.ok(row.p.every(p=>p.length===2&&p.every(Number.isFinite)));
    assert.ok(Math.abs(edges(row.p).reduce((sum,[a,b])=>sum+a[0]*b[1]-a[1]*b[0],0))/2>50);
    assert.equal(row.h,3.2);
    assert.equal(row.heightSource,'visual_estimate');
    assert.match(row.heightBasis,/Unknown height/);
  }
});
for(const [name,world] of [['Streets',streets],['November',november],['Racing',racing]]){
  test(name+' includes each accepted contour exactly once',()=>{
    assert.deepEqual(world.buildings.filter(b=>ids.includes(b.id)),selected);
  });
}

test('both world variants retain road, paths, parks, water and neighboring structure clearance',()=>{
  for(const world of [streets,november]){
    const bounds=world.bounds;
    const areas=[...world.parks,...world.areas,...world.water.filter(Array.isArray),...world.waterAreas.flatMap(a=>a.polygons.map(p=>p.outer))];
    for(const shell of selected){
      assert.ok(shell.p.every(([x,z])=>x>bounds[0]+2&&x<bounds[2]-2&&z>bounds[1]+2&&z<bounds[3]-2));
      for(const {a,b,w} of world.roads)assert.ok(clearance(shell.p,a,b)>=Math.max(8,(w||0)*0.5+5),shell.id+' conflicts with street/path');
      for(const other of world.buildings){
        if(other.id!==shell.id)assert.ok(polygonClearance(shell.p,other.p)>=3.5,shell.id+' conflicts with building '+other.id);
      }
      for(const {line,width} of world.water.filter(value=>!Array.isArray(value))){
        for(let i=1;i<line.length;i++)assert.ok(clearance(shell.p,line[i-1],line[i])>width*0.5,shell.id+' overlaps a waterway');
      }
      for(const mask of areas)assert.ok(polygonClearance(shell.p,mask)>0,shell.id+' overlaps a protected surface');
    }
  }
});

test('every new contour stays outside the 15 m envelope of all twenty active urban tracks',()=>{
  assert.equal(URBAN_RACE_ROUTES.length,20);
  for(const shell of selected){
    for(const track of URBAN_RACE_ROUTES){
      for(const [a,b] of edges(track.points))assert.ok(clearance(shell.p,a,b)>=15,shell.id+' conflicts with route '+track.id);
    }
  }
});
