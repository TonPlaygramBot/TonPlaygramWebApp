import {WORLD} from './shared/world.mjs';
import {clearRoadSegment,clearStreetPoint} from './shared/streetSafety.mjs';
import {pavementHeight} from './shared/streetLayout.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';
import {MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {CANOPY_TREES,type CanopyTree} from '../tirana-street-life/canopyRegistry.mjs';
import {SOLO_STREET_TREE_INFILL} from './soloStreetTreeInfill';

// South sidewalk, immediately east of 21 Dhjetori (OSM eastbound way
// 173207963). The IrdiIs 24 February sequence shows the upright deciduous
// row, a red road-side cycle strip and no fence on this public sidewalk.
// OSM exact roots, not inferred intervals; failed roots are not moved.
export const KAVAJE_21_ROOTS=[
 [4653419556,19.8039907,41.3258318],
 [4653419549,19.8040604,41.3258438],
 [4653419548,19.8041543,41.3258801],
 [4653419547,19.8042267,41.3259063],
 [4653353572,19.8043072,41.3259284],
 [4653353571,19.8043957,41.3259647],
 [4653353570,19.8044654,41.3259808],
 [4653353569,19.8045352,41.326005],
] as const;
const [lat,lon]=WORLD.origin,degree=111320;
const near=[...MAPPED_TREES,...CANOPY_TREES,...SOLO_STREET_TREE_INFILL].filter(t=>t.x>-1280&&t.x<-1160&&t.z>145&&t.z<230);
const authored= WORLD.roads.some(r=>r.id==='173207963:0'&&r.a.join(',')==='-1253.33,188.62'&&r.b.join(',')==='-1216.34,173.21'&&r.w===6.2);
export const KAVAJE_21_CURBSIDE_TREES:readonly CanopyTree[]=authored?KAVAJE_21_ROOTS.flatMap(([source,lng,phi])=>{
 const x=(lng-lon)*degree*Math.cos(lat*Math.PI/180),z=(lat-phi)*degree;
 if(pavementHeight(x,z)<.20||!clearStreetPoint({x,z},.58)||
    !clearRoadSegment([x,z],[x,z],.58)||coversCrossing([x-.16,z],[x+.16,z],.58,1.5)||
    near.some(t=>Math.hypot(t.x-x,t.z-z)<3.5))return [];
 return [{id:`node/${source}`,x,z,height:8.6,crown:4.4,shape:'upright',seed:54,zone:'kavaje-21-curb',
  accuracy:'Exact projected OSM tree node, photo-confirmed upright street-tree habit',
  speciesAccuracy:'Approximate visible habit; species and dimensions unmeasured'}];
}):[];
