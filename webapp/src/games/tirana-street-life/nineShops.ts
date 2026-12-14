import {WORLD} from '../tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {STREET_LIFE} from './registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from './additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from './arterialFrontageData.mjs';
import {LOCAL_SHOPS} from './districtShops.mjs';
import {nineFrontages} from './nineFrontages.mjs';
import {reviewedKavajeFrontage} from './reviewedKavajeFrontage.mjs';

// The ground floor and the relief layer share one ownership decision.
// No terrain or store data is materialised by importing a sign painter.
let extra: ReturnType<typeof nineFrontages> | undefined;
export function nineShops(){
 return extra??=nineFrontages(WORLD,[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,
  ...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts]);
}

// Checked separately from the nine-storey gallery, shared with Racing's
// architectural opening mask so both clients reserve the same bay.
let kavaje: ReturnType<typeof reviewedKavajeFrontage> | undefined;
export function kavajeShops(){
 return kavaje??=reviewedKavajeFrontage(WORLD,[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,
  ...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts]);
}
