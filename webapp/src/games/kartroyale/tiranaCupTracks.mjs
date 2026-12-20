import {buildRaceCatalog} from './raceCatalog.mjs';
import {URBAN_ROUTE_LAYOUT_VERSION} from './urbanRouteQuality.mjs';
import {CUP_STREETS} from './tiranaCupStreets.mjs';

// Rounded race distances for the garage. No clipping or road search on import.
export const TIRANA_CUP_TRACKS = Object.freeze(
  CUP_STREETS.map(({id,name,length})=>Object.freeze({id,name,length}))
);

let catalog;

/** This catalog deliberately has no legacy aliases or public race entries.
 * The regular room validator and career books cannot select a local Cup leg.
 * Use the same road surface, start grid and width constraints as city racing.
 */
export function makeCupTrack(id) {
  if (!TIRANA_CUP_TRACKS.some(stage=>stage.id===id)) throw Error('Unknown Tirana Cup circuit');
  if (!catalog) {
    catalog=buildRaceCatalog({TRACKS:[],CUPS:[],normalizeTrack:key=>key},[],[],
      CUP_STREETS.map(stage=>({
        ...stage,lapLimit:1,district:stage.name,ground:'#6e855c',surface:'asphalt',
        routeClass:'main-roads',mapVersion:URBAN_ROUTE_LAYOUT_VERSION
      }))
    );
  }
  return catalog.makeTrack(id);
}
