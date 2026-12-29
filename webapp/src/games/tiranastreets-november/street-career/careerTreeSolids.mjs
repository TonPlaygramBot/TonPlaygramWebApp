import {CITY_COMPLETION} from '../../tirana-city-completion/data.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {keepInferredTree} from '../../tirana-environment/fixturePlacement.mjs';
import {LANA_TREES,seatBankTrees} from '../../tirana-environment/lanaBankTrees.mjs';
import {keepSquareTree} from '../../tirana-environment/publicRealmCore.mjs';
import {keepRiniaTree} from '../../tirana-environment/riniaGardens.mjs';
import {SQUARE_GARDEN_TREES} from '../../tirana-landmarks/squareGarden.mjs';
import {CANOPY_TREES} from '../../tirana-street-life/canopyRegistry.mjs';
import {pointInUrbanBounds} from '../../tiranastreets/shared/urbanBounds.mjs';
import {DURRES_RETAIL_TREES,KAVAJE_21_CURBSIDE_TREES,KAVAJE_MEDIAN_TREES,SOLO_STREET_TREE_INFILL} from '../shared/streetTreeSites.mjs';
import {withVerifiedTreeMetadata} from '../shared/verifiedStreetDecor.mjs';

// Match the two MatureTreeLayer owners, including moved roots and the
// riverbank's suppressed/height-adjusted sites. The shared Royale inventory
// deliberately omits stems on paths and limits itself to surveyed nodes.
// In Career even these visible trunks and planted rows need physical cover.
export function* careerTreeSolids(indexed){
  const owned=new Set(indexed.map(s=>s.id));
  for(const trees of [
    seatBankTrees(CANOPY_TREES).filter(keepRiniaTree), SQUARE_GARDEN_TREES,
    LANA_TREES, SOLO_STREET_TREE_INFILL, DURRES_RETAIL_TREES, KAVAJE_MEDIAN_TREES,
    KAVAJE_21_CURBSIDE_TREES, CITY_COMPLETION.trees.filter(keepInferredTree)
  ])for(const source of trees){
    const id='trunk:'+source.id;
    // Lake woods and Parliament gardens already have engine-owned solids.
    if(owned.has(id)||owned.has(source.id))continue;
    const tree=withVerifiedTreeMetadata(source);
    const {x,z,crown,height,baseOffset=0}=tree;
    if(!keepSquareTree(tree)||!pointInUrbanBounds(tree,Math.max(1,crown/2)))continue;
    owned.add(id);
    const r=Math.min(.24,Math.max(.10,crown*.038));
    yield {id,fixture:true,material:'wood',baseY:groundHeight(x,z)+baseOffset,
      h:Math.min(3.5,height*.48),p:[[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]]};
  }
}
