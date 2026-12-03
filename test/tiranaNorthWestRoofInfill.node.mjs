import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OSM_NORTH_WEST_ROOF_INFILL as selected} from '../webapp/src/games/tirana-city-source/osmNorthWestRoofInfill.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {DISTRICT_ROUTES} from '../webapp/src/games/kartroyale/district-routes.mjs';

const ids=['1558799742','1559971084'];
test('include only two reviewed rings, with provenance and explicitly unverified height',()=>{
  assert.deepEqual(selected.map(r=>r.id),ids);
  for(const r of selected){
    assert.equal(r.sourceFootprint,'osm-way:'+r.id);
    assert.equal(r.h,3.2);
    assert.equal(r.heightSource,'visual_estimate');
    assert.match(r.heightBasis,/Unknown height/);
    assert.equal(r.p.length,4);
    const area=Math.abs(r.p.reduce((sum,a,i)=>{const b=r.p[(i+1)%r.p.length];return sum+a[0]*b[1]-b[0]*a[1];},0)/2);
    assert.ok(area>100 && area<2000);
  }
});
for(const [label,world] of [['Streets',streets],['November',november],['Racing',racing]]){
  test(label+' includes the two exact shared rings, once apiece',()=>{
    assert.deepEqual(world.buildings.filter(b=>ids.includes(b.id)),selected);
    assert.ok(!world.buildings.some(b=>b.id==='1558799740'));
  });
}

const edges = points => points.map((point, i) => [point, points[(i + 1) % points.length]]);
const turn = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function pointDistance(p, a, b) {
  const x=b[0]-a[0], y=b[1]-a[1], squared=x*x+y*y;
  const t=squared ? Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/squared)) : 0;
  return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);
}
function edgeDistance(a,b,c,d) {
  if(turn(a,b,c)*turn(a,b,d)<0 && turn(c,d,a)*turn(c,d,b)<0)return 0;
  return Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b));
}
function inside(p, poly) {
  let result=false;
  for (const [a,b] of edges(poly)) {
    if ((a[1]>p[1]) !== (b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) result=!result;
  }
  return result;
}
function clearance(poly,a,b) {
  if (inside(a,poly)||inside(b,poly)) return 0;
  return Math.min(...edges(poly).map(([c,d])=>edgeDistance(a,b,c,d)));
}

test('retain conservative clearance from roads, footpaths and closed district tracks', () => {
  const routeSegments = DISTRICT_ROUTES.flatMap(({points})=>edges(points));
  assert.ok(routeSegments.length > 0);
  for (const shell of selected) {
    for (const world of [streets,november]) {
      for (const {a,b,w} of world.roads) {
        assert.ok(clearance(shell.p,a,b)>=Math.max(8,(w||0)*0.5+5),shell.id+' too close to road/path');
      }
    }
    for (const [a,b] of routeSegments) {
      assert.ok(clearance(shell.p,a,b)>=15,shell.id+' too close to district route');
    }
  }
});
