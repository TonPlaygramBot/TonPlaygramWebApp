// The coverage archive predates the smaller playable rectangle. Restore
// only its out-of-bounds hosts in this fixture. Every in-bounds sign still
// requires a building drawn from the production world.
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {BUSINESS_SITES} from '../webapp/src/games/tirana-city-source/businessSites.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/sourceData.mjs';
import {EAST} from '../webapp/src/games/tirana-east/sourceData.mjs';
import {OBSERVED_HEIGHTS} from '../webapp/src/games/tirana-city-source/neighbourhoodProfiles.mjs';

const outside=new Set(BUSINESS_SITES.sites.filter(s=>!pointInUrbanBounds(s)).map(s=>s.buildingId));
const archived=[...NEIGHBOURHOOD.buildings,...EAST.buildings].filter(b=>outside.has(b.id)).map(b=>{
 const record=OBSERVED_HEIGHTS[b.id];
 return record?{...b,h:record.height,originalHeight:b.h,heightBasis:record.basis,visualHeightSource:record.source}:b;
});
export const reviewWorld={...WORLD,buildings:[...archived,...WORLD.buildings]};
