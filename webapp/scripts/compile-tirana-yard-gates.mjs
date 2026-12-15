// Place the existing folded gate pair either side of a mapped opening.
// All checks use the rounded coordinates that ship to both games.
import {readFileSync,writeFileSync} from 'node:fs';
import {fixtureClearance} from './compile-tirana-residential-frontage.mjs';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/kartroyale/racingWorld.mjs';
import {TRACKS,makeTrack} from '../src/games/kartroyale/simulation.mjs';
import {ribbonExclusion} from '../src/games/tirana-street-detail/roadDetailCore.mjs';
import {bounds,spatialIndex} from '../src/games/tirana-city-completion/placementCore.mjs';
import {wallWorldMask,wallSegmentDistance} from '../src/games/tirana-environment/perimeterWallCore.mjs';
import {CLIPPED_WALL_PANELS} from '../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from '../src/games/tirana-environment/mappedResidentialReturnData.mjs';
import {BOUNDARY_EXTENSIONS} from '../src/games/tirana-environment/mappedBoundaryExtensions.mjs';
import {BOUNDARY_INFILL} from '../src/games/tirana-environment/mappedBoundaryInfill.mjs';
import {PITCH_FENCES} from '../src/games/tirana-environment/mappedPitchFences.mjs';
import {COURTYARD_PANELS} from '../src/games/tirana-environment/mappedCourtyardPanels.mjs';
import {YARD_INFILL_ROWS} from '../src/games/tirana-environment/yardInfillData.mjs';
import {CANOPY_TREES} from '../src/games/tirana-street-life/canopyRegistry.mjs';
import {STREET_PROPS} from '../src/games/tiranastreets/shared/streetDressing.mjs';
import {GUIDE_SIGNS} from '../src/games/tirana-street-detail/guideSignsData.mjs';
import {URBAN_SIGNS} from '../src/games/tirana-street-detail/urbanSignsData.mjs';
import {JUNCTION_NAMES} from '../src/games/tirana-street-detail/junctionNameData.mjs';

const input=JSON.parse(readFileSync(process.argv[2],'utf8'));
if(input.archive!=='dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602'||
   input.comparison!=='93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf')
  throw Error('Expected verified gate nodes');
const tracks=TRACKS.map(({id})=>makeTrack(id));
const fixtures=fixtureClearance(tracks);
const ribbons=tracks.map(ribbonExclusion);
const worlds=[streets,racing].map(world=>({
  clear:wallWorldMask(world),
  roads:spatialIndex(world.roads.filter(r=>!r.tunnel&&r.w>0),r=>bounds([r.a,r.b]))
}));
const boundaries=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,
  ...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS,...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL,
  ...PITCH_FENCES,...COURTYARD_PANELS].map(r=>r.slice(2,6));
const edges=spatialIndex([...boundaries,...YARD_INFILL_ROWS],r=>bounds([r.slice(0,2),r.slice(2,4)]));
const props=spatialIndex([...CANOPY_TREES,...STREET_PROPS,
  ...[...GUIDE_SIGNS,...URBAN_SIGNS,...JUNCTION_NAMES].map(([,x,z])=>({x,z}))],({x,z})=>[x,z,x,z]);

const gates=[];
let alignedCount=0;
for(const [node,x,z,dx,dz,kind,aligned] of input.rows){
  // 4 m service road with both paving strips, 2.4 m path, or no street.
  const gap={drive:8.8,walk:4.32,free:3.2}[kind];
  if(!Number.isSafeInteger(node)||node<=0||![x,z,dx,dz,gap].every(Number.isFinite)||
     Math.abs(Math.hypot(dx,dz)-1)>.00001)
    throw Error('Invalid gate candidate');
  const at=t=>[x+t*dx,z+t*dz].map(v=>+v.toFixed(4));
  const radius=gap/2+1.06;
  const a=at(-radius),b=at(radius);
  // Keep the opening itself clear of other walls, gates, props and races.
  if(!fixtures({x,z,a,b,len:2*radius,depth:.4}))continue;
  if(props(x,z,radius+1.2).some(p=>wallSegmentDistance(a,b,[p.x,p.z],[p.x,p.z])<1.2))continue;
  if(edges(x,z,radius+3).some(r=>wallSegmentDistance(a,b,r.slice(0,2),r.slice(2,4))<(r[6]?3:.9)))continue;
  if(gates.some(r=>wallSegmentDistance(a,b,r.slice(0,2),r.slice(2,4))<3))continue;
  const n=Math.ceil(2*radius);
  const samples=Array.from({length:n+1},(_,i)=>[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]);
  if(ribbons.some(hit=>samples.some(([u,v])=>hit(u,v,1.37))))continue;
  // Only the folded leaves and piers occupy space. Reserve 1 cm extra
  // inside each opening for coordinate rounding and the panel transform.
  const flanks=[[a,at(-gap/2+.01)],[at(gap/2-.01),b]];
  if(worlds.some(({clear,roads})=>flanks.some(([p,q])=>!clear(p,q,.4)||
    roads(x,z,radius+25).some(r=>wallSegmentDistance(p,q,r.a,r.b)<r.w/2+(r.walk ? .9 : 2.32)))))continue;
  // The base yard seeds are unsigned 32-bit hashes. Offset by 2^32 to
  // preserve node identities without accidentally sharing a yard cell.
  gates.push([...a,...b,1.45,0,gap,node+2**32,0,0,1]);
  if(aligned)alignedCount++;
}
const file=new URL('../src/games/tirana-environment/mappedYardGates.mjs',import.meta.url);
writeFileSync(process.argv[3]??file,
  '// Generated by compile-tirana-yard-gates.mjs. © OpenStreetMap contributors, ODbL 1.0.\n'+
  '// Seed = 2^32 + OSM node ID. Dimensions are estimates.\n'+
  'export const MAPPED_YARD_GATES=[\n'+gates.map(r=>JSON.stringify(r)+',').join('\n')+'\n];\n');
console.log({gates:gates.length,aligned:alignedCount});
