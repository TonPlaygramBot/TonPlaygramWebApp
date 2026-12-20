import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {SQUARE_GARDEN_TREES} from '../../tirana-landmarks/squareGarden.mjs';
import {CITY_COMPLETION} from '../../tirana-city-completion/data.mjs';
import {LANA_TRUNK_LEVELS} from '../../tirana-environment/lanaBankData.mjs';
import {keepSquareTree} from '../../tirana-environment/publicRealmCore.mjs';
import {keepRiniaTree} from '../../tirana-environment/riniaGardens.mjs';
import {CANOPY_TREES} from '../../tirana-street-life/canopyRegistry.mjs';
import {pointInUrbanBounds} from '../../tiranastreets/shared/urbanBounds.mjs';
import {SOLO_SIGNAL_FIXTURES} from '../shared/streetLayout.mjs';
import {withVerifiedTreeMetadata} from '../shared/verifiedStreetDecor.mjs';
import {omittedStems} from './fixtureExclusions.mjs';

// Expose only the stem at walking height. Leaves, lenses, mast arms and
// the tops of these narrow fixtures never form landing or climbing surfaces.
function stem(id,x,z,r,h){
  return {id,fixture:true,baseY:groundHeight(x,z),h,minY:0,p:[[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]]};
}

// The live lights replace the passive casings only on these approaches.
// This also excludes the old inferred pole when the controller ID moved.
export function visibleSignalPoles(){
  return [...SOLO_SIGNAL_FIXTURES,...CITY_COMPLETION.fixtures.filter(p=>
    p.kind==='traffic_signals' && !SOLO_SIGNAL_FIXTURES.some(s=>
      s.id===p.id || Math.hypot(s.point[0]-p.point[0],s.point[1]-p.point[1])<9))];
}

export function* stemCandidates(){
  const banks=new Map(LANA_TRUNK_LEVELS);
  for(const trees of [CANOPY_TREES,CITY_COMPLETION.trees,SQUARE_GARDEN_TREES])for(const tree of trees){
    if(!tree.id.startsWith('node/') || tree.placement || !keepSquareTree(tree) ||
      !keepRiniaTree(tree) || banks.has(tree.id))continue;
    const {x,z,crown,height}=withVerifiedTreeMetadata(tree);
    if(!pointInUrbanBounds(tree,Math.max(1,crown/2)))continue;
    const r=Math.min(.24,Math.max(.10,crown*.038));
    yield stem('trunk:'+tree.id,x,z,r,Math.min(3.5,height*.48));
  }
  for(const p of visibleSignalPoles()){
    yield stem('signal:'+p.id,p.x,p.z,.086,3.04);
  }
}

// The offline check excludes stems intruding into mapped paths, crossing
// landings, carriageways, physical fences, other fixtures or the river.
export function* royaleFixtureSolids(){
  for(const p of stemCandidates())if(!omittedStems.has(p.id))yield p;
}
