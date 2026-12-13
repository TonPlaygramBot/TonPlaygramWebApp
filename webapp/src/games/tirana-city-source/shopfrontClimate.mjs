import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {BUSINESS_SITES} from './businessSites.mjs';
import {QUARTER} from '../tirana-tabakeve/quarterData.mjs';

// Existing owners of rendered shopfronts; compare building IDs, not nearby
// coordinates that can belong to a different building across the street.
const storefronts=new Set();
for(const rows of [NEIGHBOURHOOD.storefronts,STREET_LIFE.storefronts,QUARTER.storefronts,BUSINESS_SITES.sites])
 for(const row of rows)if(row.buildingId!=null)storefronts.add(String(row.buildingId));
const commercialTop=new Map([
 ['651919189',3.2], // Existing stacked Vjosa row, Petro Nini
 ['620371610',5.6], // Retained Petro Nini two-tier storefront fallback
 ['682723386',5.65], // Todi Shkurti upper-tier gym over shops
 ['443994901',6.4], // Big London / Dhoma Britanike existing commercial frontage
]);

/** Existing owners of the ground-level facade, in building-local metres. */
export function groundRetailHeight(building){
 const id=String(building.id);
 const tags=building.tags||{};
 const groundRetail=storefronts.has(id)||(!!tags.shop&&tags.shop!=='no'&&tags.shop!=='vacant')||['retail','commercial','supermarket','kiosk','hotel'].includes(tags.building);
 return Math.max(groundRetail?3.2:0,commercialTop.get(id)??0);
}

/** bottomY is relative to the building base and includes the unit's casing,
 * not its window row center. Leave upper housing hardware and other art alone. */
export function allowsFacadeAirConditioner(building,bottomY,renderedRetailTop=0){
 const top=Math.max(groundRetailHeight(building),renderedRetailTop);
 return !top||bottomY>=top;
}
