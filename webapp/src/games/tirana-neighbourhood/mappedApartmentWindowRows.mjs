import {GORENJE_UPPER_ID,PETRO_GAP_UPPER_ID} from '../tirana-tabakeve/petroGorenjeUpperParts.mjs';
import {HERO_IDS} from './assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES,OBSERVED_HEIGHTS} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {housingProfile} from '../tirana-east/housingCore.mjs';

// OSM storey tags, on the confirmed apartment cluster only; generic
// building tags elsewhere must not be assumed to be residential.
const PETRO_TAGGED_APARTMENTS = new Map([
 ['443995063','5'], // Shyqyri Ishmi, retained existing correction
 ['620371024','5'], ['620371611','5'], ['620369881','9'] // Dalip Zavalani
]);

/** Shared mapped apartment storey grid. Heights remain source inputs; bay
 * count and intervals are a rendering approximation, not window surveying. */
export function mappedApartmentWindowRows(b) {
 const tags=b.tags||{},id=String(b.id);
 const knownPetroHousing=tags.building==='yes'&&PETRO_TAGGED_APARTMENTS.has(id)&&tags['building:levels']===PETRO_TAGGED_APARTMENTS.get(id);
 const observedPetro=id==='1210708943'&&tags.building==='apartments'&&tags['building:levels']==null&&
  b.h===OBSERVED_HEIGHTS[id].height ? OBSERVED_HEIGHTS[id].visualLevels : undefined;
 if((!knownPetroHousing&&!['apartments','residential'].includes(tags.building))||b.special||
    tags.amenity||tags.historic||tags.military||tags.construction||
    !Number.isFinite(b.h)||HERO_IDS.has(id)||COMPLETED_BUILDING_IDS.has(id)||(!observedPetro&&AGED_HOUSING_IDS.has(id))||
    DEDICATED_ACCESS_BUILDING_IDS.has(id)||NEIGHBOURHOOD_REFERENCE_PROFILES[id]||housingProfile(b))return null;
 const authoredGorenje=(id===GORENJE_UPPER_ID||id===PETRO_GAP_UPPER_ID)&&b.sourceBuildingId==='1227869699';
 const levels=Number(authoredGorenje?b.visualLevels:tags['building:levels']??observedPetro),minimum=Number(authoredGorenje?b.visualMinLevel:tags['building:min_level']||0);
 const low=Math.max(0,b.minHeight||0),top=b.h-Math.max(0,Number(b.roofHeight)||0);
 const count=levels-minimum,storey=(top-low)/count;
 if(!Number.isInteger(levels)||!Number.isInteger(minimum)||minimum<0||
    count<2||count>80||storey<2.25||storey>5.5||!Number.isFinite(storey))return null;
 return Array.from({length:count},(_,i)=>({
  y:low+(i+.52)*storey,height:Math.min(1.65,storey*.55),ornament:minimum>0||i>0
 }));
}
