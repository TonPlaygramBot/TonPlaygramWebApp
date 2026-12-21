import clipping,{type Polygon,type MultiPolygon} from 'polygon-clipping';
import {expect,test} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {cityRoadMasks} from './cityRoadMasks';
import {cutChannels} from './riverGeometry';
import {skenderbejStoneMask,squareGreenSurfaces,parkuEuropaStoneMask} from './squareGreenSurfaces';
import {SQUARE_CONTACT_STONE_Y,squareSlabAreas} from './squarePavingContact';

const area=(mp:MultiPolygon)=>mp.reduce((sum,p)=>sum+p.reduce((out,r,i)=>{
 const shoelace=r.reduce((n,[x,z],j)=>n+x*r[(j+1)%r.length][1]-z*r[(j+1)%r.length][0],0);
 return out+(i?-1:1)*Math.abs(shoelace)/2;
},0),0);
const sample=(x:number,z:number):Polygon=>[[[x-.12,z-.12],[x+.12,z-.12],[x+.12,z+.12],[x-.12,z+.12],[x-.12,z-.12]]];
const [ring]=squareSlabAreas(WORLD);
const raw=[ring] as Polygon;
const legacy=parkuEuropaStoneMask(WORLD)(raw) as MultiPolygon;
const roadSafe=cutChannels(ring).flatMap(rings=>cityRoadMasks().plaza(rings)) as MultiPolygon;
const candidate=roadSafe.flatMap(skenderbejStoneMask(WORLD)) as MultiPolygon;

test('both finished and fallback square surfaces keep the at-grade approach asphalt out of plaza tiles',()=>{
 const roadFootprint=clipping.difference(raw,roadSafe);
 expect(area(clipping.intersection(legacy,roadFootprint))).toBeGreaterThan(1000);
 expect(area(clipping.intersection(candidate,roadFootprint))).toBeCloseTo(0,7);
 expect(area(clipping.difference(candidate,raw))).toBeCloseTo(0,7);
 for(const point of [[0,0],[8.9,36.6]]){
  const retained=sample(point[0],point[1]);
  expect(area(clipping.intersection(candidate,retained))).toBeCloseTo(area([retained]),8);
 }
});

test('decorative stone does not cover existing green islands or verified overlapping buildings',()=>{
 const greens=squareGreenSurfaces(WORLD);
 expect(greens.failures).toEqual([]);
 expect(area(clipping.intersection(legacy,greens.polygons as MultiPolygon))).toBeGreaterThan(800);
 expect(area(clipping.intersection(candidate,greens.polygons as MultiPolygon))).toBeCloseTo(0,7);
 for(const id of ['623745933','624093871']){
  const building=WORLD.buildings.find(b=>String(b.id)===id);
  expect(building).toBeDefined();
  const p=[building!.p] as Polygon;
  expect(area(clipping.intersection(legacy,p))).toBeGreaterThan(100);
  expect(area(clipping.intersection(candidate,p))).toBeCloseTo(0,7);
 }
});

test('Europa grade and independent worlds are untouched by the plaza visual mask',()=>{
 const greens=squareGreenSurfaces(WORLD,[],true);
 expect(greens.polygons).toHaveLength(6);
 for(const polygon of greens.polygons)for(const ring of polygon)for(const [x,z] of ring)
  expect(groundHeight(x,z)).toBe(0);
 expect(SQUARE_CONTACT_STONE_Y).toBe(.006);
 expect(skenderbejStoneMask({origin:[0,0]})(raw)[0]).toBe(raw);
});
