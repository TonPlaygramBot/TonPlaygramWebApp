import {WORLD as world} from '../tiranastreets/shared/world.mjs';
import clipping,{type MultiPolygon,type Polygon} from 'polygon-clipping';
import {expect,test} from 'vitest';
import {parkuEuropaStoneMask,squareGreenSurfaces} from './squareGreenSurfaces';
import {squareSlabAreas} from './squarePavingContact';

const area=(polygons:MultiPolygon)=>polygons.reduce((sum,polygon)=>sum+polygon.reduce((total,r,i)=>total+(i?-1:1)*Math.abs(
  r.reduce((v,[x,z],j)=>v+x*r[(j+1)%r.length][1]-z*r[(j+1)%r.length][0],0)
)/2,0),0);

test('both Tirana 27 stone passes can reserve the same existing Parku Europa grass footprint',()=>{
  const [ring]=squareSlabAreas(world);
  const original=[ring] as Polygon;
  const {polygons,failures}=squareGreenSurfaces(world,[],true);
  expect(failures).toEqual([]);
  const lawn=polygons as MultiPolygon;
  const overlap=clipping.intersection(original,lawn);
  expect(area(overlap)).toBeGreaterThan(2000);
  const adjusted=parkuEuropaStoneMask(world)(original) as MultiPolygon;
  expect(area(clipping.intersection(adjusted,lawn))).toBeCloseTo(0,8);
  expect(area(adjusted)+area(overlap)).toBeCloseTo(area([original]),7);
  expect(area(clipping.difference(adjusted,original))).toBeCloseTo(0,8);
  // Preserve the plaza north of the monument and the path between these lawns.
  for(const point of [[0,0],[8.9,36.6]]){
    const [x,z]=point;
    const marker=[[[x-.12,z-.12],[x+.12,z-.12],[x+.12,z+.12],[x-.12,z+.12],[x-.12,z-.12]]] as Polygon;
    expect(area(clipping.intersection(marker,adjusted))).toBeCloseTo(area([marker]),8);
  }
});
test('unrelated world stones preserve their original emit by reference',()=>{
  const original=[[[0,0],[1,0],[1,1],[0,0]]];
  expect(parkuEuropaStoneMask({...world,origin:[0,0]})(original)[0]).toBe(original);
});
