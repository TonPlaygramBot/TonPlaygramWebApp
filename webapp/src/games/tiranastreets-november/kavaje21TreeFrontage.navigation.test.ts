import {describe,expect,it} from 'vitest';
import {KAVAJE_21_CURBSIDE_TREES,KAVAJE_21_ROOTS} from './kavaje21TreeFrontage';
import {clearRoadSegment,clearStreetPoint} from './shared/streetSafety.mjs';
import {pavementHeight} from './shared/streetLayout.mjs';
import {WORLD} from './shared/world.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';

describe('Kavajës verified immediate east frontage',()=>{
 it('keeps only the exact OSM trunk that fits and never shifts the seven excluded trees',()=>{
  expect(KAVAJE_21_ROOTS).toHaveLength(8);
  expect(KAVAJE_21_CURBSIDE_TREES.map(t=>t.id)).toEqual(['node/4653419549']);
  const [tree]=KAVAJE_21_CURBSIDE_TREES;
  const [,lng,phi]=KAVAJE_21_ROOTS[1], [lat,lon]=WORLD.origin;
  expect(tree.x).toBe((lng-lon)*111320*Math.cos(lat*Math.PI/180));
  expect(tree.z).toBe((lat-phi)*111320);
 });
 it('keeps its existing raised footway, carriageways and crossings clear',()=>{
  const [{x,z}]=KAVAJE_21_CURBSIDE_TREES;
  expect(pavementHeight(x,z)).toBe(.23);
  expect(clearStreetPoint({x,z},.58)).toBe(true);
  expect(clearRoadSegment([x,z],[x,z],.58)).toBe(true);
  expect(coversCrossing([x-.16,z],[x+.16,z],.58,1.5)).toBe(false);
 });
});
