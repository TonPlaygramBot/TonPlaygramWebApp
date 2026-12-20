// Move existing generic near-kit doors only where the entrance is a node
// of the very same retained way. Never snap a nearby address to a building.
import {gunzipSync} from 'node:zlib';
import {writeFileSync,readFileSync} from 'node:fs';
import {readSourceArchive} from './sourceArchive.mjs';
import {businessSites} from './houseSurvey.mjs';
import {WORLD} from '../../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../../src/games/kartroyale/racingWorld.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../../src/games/tirana-neighbourhood/assets.mjs';
import {EXTERIOR_REVISIONS} from '../../src/games/tirana-neighbourhood/exteriorRevisions.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../../src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {REVIEWED_BUILDING_HEIGHTS} from '../../src/games/tirana-city-source/reviewedBuildingHeights.mjs';
import {facadeEdges} from '../../src/games/tirana-city-source/sourceCore.mjs';
import {CIVIC_EXTERIORS} from '../../src/games/tirana-city-source/CivicExteriorSites.ts';
import {AGED_HOUSING_IDS} from '../../src/games/tirana-city-source/housingRegistry.mjs';
import {groundRetailHeight} from '../../src/games/tirana-city-source/shopfrontClimate.mjs';
import {COMPLETED_BUILDING_IDS} from '../../src/games/tirana-city-completion/buildingRegistry.mjs';
import {bounds,spatialIndex,hash,distance,inside} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {fitEntrance} from '../../src/games/tirana-city-completion/mappedEntrance.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../../src/games/tiranastreets/shared/rooftopSiteConfig.mjs';
import {anchors} from '../../src/games/tirana-tabakeve/eastAnchors.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../../src/games/tirana-environment/yardInfillData.mjs';
import {CLIPPED_WALL_PANELS} from '../../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from '../../src/games/tirana-environment/mappedResidentialReturnData.mjs';

const src=new URL('../../../assets-source/tirana-urban/source.osm.json.gz',import.meta.url);
const output=new URL('../../src/games/tirana-city-completion/entrancePoints.mjs',import.meta.url);
const {elements}=JSON.parse(gunzipSync(readSourceArchive(src)));
const nodes=new Map(elements.filter(o=>o.type==='node'&&o.tags?.entrance).map(o=>[o.id,o]));
const hosts=new Map(NEIGHBOURHOOD.buildings.map(b=>[b.id,b]));
const authored=new Set([...HERO_IDS,...COMPLETED_BUILDING_IDS,...AGED_HOUSING_IDS,...DEDICATED_ACCESS_BUILDING_IDS,
 ...businessSites,...anchors.map(([k])=>k),...ADDITIONAL_COMMERCIAL_FRONTAGES.map(s=>String(s.buildingId))]);
const yards=new Set(RESIDENTIAL_YARD_ROWS.map(r=>r[7]));
const fences=spatialIndex([...RESIDENTIAL_YARD_ROWS,...YARD_INFILL_ROWS,
 ...[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,
    ...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS].map(r=>r.slice(2,6))],
 r=>bounds([r.slice(0,2),r.slice(2,4)]));
function checkWorld(world){
 const byId=new Map(world.buildings.map(b=>[String(b.id),b]));
 const buildings=spatialIndex(world.buildings,b=>bounds(b.p));
 const roads=spatialIndex(world.roads.filter(r=>!r.walk&&!r.bridge&&!r.tunnel),r=>bounds([r.a,r.b]));
 return (id,p)=>{
  const host=byId.get(id);
  if(!host||host.special||host.reviewedWall!=null||!host.p.some(q=>q[0]===p[0]&&q[1]===p[1]))return false;
  // A 1.8 m circle covers both canopy corners and the threshold.
  return !roads(...p,25).some(r=>distance(p,r.a,r.b)<r.w/2+1.8) &&
   !buildings(...p,2).some(n=>n!==host&&(inside(...p,n.p,n.holes)||
      n.p.some((a,i)=>distance(p,a,n.p[(i+1)%n.p.length])<1.8)));
 };
}
const clear=[checkWorld(WORLD),checkWorld(racing)];
const cm=n=>Math.round(100*n)/100;
const result=[];
for(const way of elements){
 if(way.type!=='way'||!['yes','apartments','residential'].includes(way.tags?.building))continue;
 const id=String(way.id),b=hosts.get(id);
 if(!b||CIVIC_EXTERIORS.has(id)||authored.has(id)||EXTERIOR_REVISIONS[id]||NEIGHBOURHOOD_REFERENCE_PROFILES[id]||
    REVIEWED_BUILDING_HEIGHTS[id]||yards.has(hash(id))||groundRetailHeight(b)>0)continue;
 const entries=[...new Set(way.nodes)].map(k=>nodes.get(k)).filter(Boolean);
 if(entries.length!==1)continue;
 const {lat,lon,tags,id:node}=entries[0];
 if(!['yes','main'].includes(tags.entrance)||tags.level&&tags.level!=='0'||tags.access||tags.indoor)continue;
 const x=cm((lon-19.8188)*111320*Math.cos(41.3275*Math.PI/180)),z=cm((41.3275-lat)*111320);
 const slot=b.p.findIndex(p=>p[0]===x&&p[1]===z),n=b.p.length;
 if(slot<0)continue;
 const ref=[node,slot,way.tags.building,...b.p[(slot+n-1)%n],x,z,...b.p[(slot+1)%n]];
 const edges=facadeEdges(b.p),door=fitEntrance(b,edges,ref);
 if(!door||!edges.some(e=>e.length>5)||!clear.every(test=>test(id,[x,z])))continue;
 if(fences(x,z,2).some(row=>distance([x,z],row.slice(0,2),row.slice(2,4))<1.8))continue;
 result.push(' '+id+':'+JSON.stringify(ref)+',');
}
const encoded='// © OpenStreetMap contributors, ODbL 1.0. Generated by compileMappedEntrances.mjs.\n'+
 '// Way → entrance node, vertex index, building tag and three adjacent local XZ pairs.\n'+
 'export const ENTRANCE_POINTS={\n'+result.join('\n')+'\n};\n';
if(process.argv.includes('--check')){
 if(readFileSync(output,'utf8')!==encoded)throw Error('Regenerate mapped entrances');
}else writeFileSync(output,encoded);
console.log(result.length,'mapped entrance points');
