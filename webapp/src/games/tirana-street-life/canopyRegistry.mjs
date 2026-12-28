import {LAKE_TREES} from './lakeTrees.mjs';
import {URBAN_TREE_NODES,URBAN_TRUNK_FIXES} from './urbanStreetNodes.mjs';
import {mappedTrunk} from './mappedTrunk.mjs';
import {MYSLYM_CANOPY} from './myslymCanopy.mjs';
import {keepInferredTree} from '../tirana-environment/fixturePlacement.mjs';
import {PARLIAMENT_GARDEN_TREES} from './parliamentGarden.mjs';
import {QUARTER} from '../tirana-tabakeve/quarterData.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {clearStreetPoint,roadsidePoint} from '../tiranastreets/shared/streetSafety.mjs';
import {MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {STREET_LIFE} from './streetLifeData.mjs';
import {CANOPY_SUPPLEMENT} from './canopySupplement.mjs';
import {NEIGHBOURHOOD_CANOPY} from './neighbourhoodCanopy.mjs';
const mature=new Map(STREET_LIFE.trees.map(t=>[t.id,t]));
// All original source trunks now share the same distant LOD as mature trees.
// Existing photo-informed dimensions take precedence; raw coordinates are retained below.
const sourceTrees=[...MAPPED_TREES.map((t,i)=>mature.get(t.id)||({
 id:t.id,x:t.x,z:t.z,shape:t.model==='tree_cypress'?'column':'upright',height:t.height||9,crown:t.crown||5.5,seed:i,zone:'mapped-trunk',accuracy:'Mapped trunk; unmeasured dimensions estimated'
})),...STREET_LIFE.trees.filter(t=>!MAPPED_TREES.some(p=>p.id===t.id)),...CANOPY_SUPPLEMENT.trees,...NEIGHBOURHOOD_CANOPY.trees,...PARLIAMENT_GARDEN_TREES,...MYSLYM_CANOPY,...LAKE_TREES,...URBAN_TREE_NODES.map(mappedTrunk)].filter(t=>pointInUrbanBounds(t));

// Source positions remain available for attribution and single-owner suppression.
const quarterDimensions=new Map(QUARTER.overrides.map(t=>[t.id,t]));
export const CANOPY_CANDIDATES=[...sourceTrees,...QUARTER.trees]
 .map(t=>({...t,...quarterDimensions.get(t.id)}))
 .map(t=>{
   const r=Math.max(.45,Math.min(.8,t.crown*.08));
   // New survey nodes must stay on their source point or be omitted.
   if(t.zone==='geofabrik-point')return clearStreetPoint(t,r)?t:null;
   return roadsidePoint(t,r);
 }).filter(t=>t&&pointInUrbanBounds(t,Math.max(1,t.crown/2)));
// Only procedural infill is withheld. Source nodes, including the
// catalogue used by the legacy trunk layer, retain their existing owner.
export const CANOPY_SOURCE_TREES=sourceTrees.filter(keepInferredTree);
// Preserve the older generator input in CANOPY_CANDIDATES. The renderer
// and collision registries both consume the same corrected point below.
const fixes=new Map(URBAN_TRUNK_FIXES.map(row=>['node/'+row[0],row]));
export const CANOPY_TREES=CANOPY_CANDIDATES.filter(keepInferredTree).map(t=>{
 const row=fixes.get(t.id);
 if(!row)return t;
 const [,mapVersion,x,z,mapTags]=row;
 const {placement,...base}=t;
 return {...base,x,z,sourceId:t.id,mapVersion,mapTags,sourceX:x,sourceZ:z,
  accuracy:'Updated OSM trunk position. Existing canopy dimensions retained.'};
});
