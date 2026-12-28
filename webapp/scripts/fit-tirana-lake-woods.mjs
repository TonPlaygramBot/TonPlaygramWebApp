// Offline only. Keep the same positions for every renderer and collider.
import {writeFileSync} from 'node:fs';
import {WORLD} from '../src/games/tiranastreets/shared/world.mjs';
import {CANOPY_TREES} from '../src/games/tirana-street-life/canopyRegistry.mjs';
import {CITY_COMPLETION} from '../src/games/tirana-city-completion/data.mjs';
import {PARK_FITTINGS} from '../src/games/tirana-environment/parkFittings.mjs';
import {bounds,distance,inside,spatialIndex} from '../src/games/tirana-city-completion/placementCore.mjs';
import {LAKE_WOODS} from './tirana/lakeWoodlands.mjs';

export function fitLakeWoods(){
 const local=([x,z])=>x>-450&&x<580&&z>1250&&z<2650;
 const roads=spatialIndex(WORLD.roads.filter(r=>local(r.a)||local(r.b)),r=>bounds([r.a,r.b]),32);
 const water=WORLD.waterAreas.flatMap(a=>a.polygons.map(p=>p.outer));
 const patches=[...WORLD.buildings.map(b=>b.p),...water].filter(p=>p.some(local));
 const areas=spatialIndex(patches,bounds,32);
 const occupied=[...CANOPY_TREES,...CITY_COMPLETION.trees,...CITY_COMPLETION.fixtures]
   .filter(p=>local([p.x,p.z])&&!p.id.startsWith('lake-wood/'));
 const margin=(q,ring,r)=>ring.some((a,i)=>distance(q,a,ring[(i+1)%ring.length])<r);
 const fitted=[];
 for(const [id,ring] of LAKE_WOODS){
  let state=id;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const [l,t,r,b]=bounds(ring),points=[];
  // Jitter within each cell to avoid rows. Keep a generous buffer along
  // trails, road aprons and shores, including the lake's little inlets.
  for(let u=l;u<r;u+=6)for(let v=t;v<b;v+=6){
   const x=+(u+6*random()).toFixed(2),z=+(v+6*random()).toFixed(2),q=[x,z];
   if(!inside(x,z,ring)||margin(q,ring,1.1))continue;
   if(roads(x,z,32).some(s=>distance(q,s.a,s.b)<s.w/2+(s.walk?2:3)))continue;
   if(areas(x,z,4).some(p=>inside(x,z,p)||margin(q,p,3.8)))continue;
   if(occupied.some(p=>Math.hypot(x-p.x,z-p.z)<4.5))continue;
   if(PARK_FITTINGS.some(([,a,c,,radius])=>Math.hypot(x-a,z-c)<radius+2))continue;
   occupied.push({x,z});points.push(q);
  }
  fitted.push([id,points]);
 }
 return fitted;
}
if(import.meta.main){
 const rows=fitLakeWoods();
 console.log(rows.map(([id,p])=>[id,p.length]));
 writeFileSync(new URL('../src/games/tirana-street-life/lakeTreeData.mjs',import.meta.url),
  '// © OpenStreetMap contributors, ODbL 1.0. Estimated stems by fit-tirana-lake-woods.mjs.\nexport const WOOD_STEMS=[\n'+
   rows.map(row=>JSON.stringify(row)).join(',\n')+'\n];\n');
}
