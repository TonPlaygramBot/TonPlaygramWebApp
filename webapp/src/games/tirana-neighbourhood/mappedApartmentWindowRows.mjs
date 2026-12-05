import {JORDAN_EXISTING_ID,JORDAN_NEW_ID} from './reviewedJordanApartments.mjs';
import {GORENJE_UPPER_ID} from '../tirana-tabakeve/petroGorenjeUpperParts.mjs';
import {HERO_IDS} from './assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {housingProfile} from '../tirana-east/housingCore.mjs';

/** Shared mapped apartment storey grid. Heights remain source inputs; bay
 * count and intervals are a rendering approximation, not window surveying. */
export function mappedApartmentWindowRows(b) {
 const tags=b.tags||{},id=String(b.id);
 // Existing five-level Shyqyri Ishmi housing has a generic OSM building type.
 const petroNorthHousing=id==='443995063'&&tags.building==='yes'&&tags['building:levels']==='5';
 if((!petroNorthHousing&&!['apartments','residential'].includes(tags.building))||b.special||
    tags.amenity||tags.historic||tags.military||tags.construction||
    !Number.isFinite(b.h)||HERO_IDS.has(id)||COMPLETED_BUILDING_IDS.has(id)||AGED_HOUSING_IDS.has(id)||
    DEDICATED_ACCESS_BUILDING_IDS.has(id)||NEIGHBOURHOOD_REFERENCE_PROFILES[id]||housingProfile(b))return null;
 const authoredGorenje=id===GORENJE_UPPER_ID&&b.sourceBuildingId==='1227869699';
 const authoredJordan=(id===JORDAN_EXISTING_ID||id===JORDAN_NEW_ID)&&b.heightSource==='visual-estimate'&&b.sourceId===id;
 const authored=authoredGorenje||authoredJordan;
 const levels=Number(authored?b.visualLevels:tags['building:levels']),minimum=Number(authored?b.visualMinLevel:tags['building:min_level']||0);
 const low=Math.max(0,b.minHeight||0),top=b.h-Math.max(0,Number(b.roofHeight)||0);
 const count=levels-minimum,storey=(top-low)/count;
 if(!Number.isInteger(levels)||!Number.isInteger(minimum)||minimum<0||
    count<2||count>80||storey<2.25||storey>5.5||!Number.isFinite(storey))return null;
 return Array.from({length:count},(_,i)=>({
  y:low+(i+.52)*storey,height:Math.min(1.65,storey*.55),ornament:minimum>0||i>0
 }));
}
