import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGE_HOSTS} from '../tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_HOSTS} from '../tirana-street-life/districtShops.mjs';
import {groundRetailHeight} from '../tirana-city-source/shopfrontClimate.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {HERO_IDS} from './assets.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {canStyleBuilding} from './districtBuildingPalette.mjs';
import {kodraPlasterWall} from './kodraPriftit.mjs';

const otherShops = new Set(ADDITIONAL_COMMERCIAL_FRONTAGES.map(s=>String(s.buildingId)));

// Both wall treatments defer to surveyed, named and separately authored exteriors.
export function plainCivilianWall(b) {
  const t=b.tags;
  if (!t || (t.building!=='yes' && t.building!=='residential' && t.building!=='apartments') ||
    !b.id || b.name || b.part || b.sourceBuildingId || t.name || t['building:part'] ||
    t.shop || t.office || t.craft || t.tourism || t.man_made || t.religion ||
    !canStyleBuilding(b) || (b.minHeight||0)!==0) return false;
  const id=String(b.id);
  if (HERO_IDS.has(id) || COMPLETED_BUILDING_IDS.has(id) || DEDICATED_ACCESS_BUILDING_IDS.has(id) ||
    NEIGHBOURHOOD_REFERENCE_PROFILES[id] || AGED_HOUSING_IDS.has(id) || otherShops.has(id) || ARTERIAL_FRONTAGE_HOSTS.has(id) || LOCAL_HOSTS.has(id) ||
    groundRetailHeight(b)>0 || kodraPlasterWall(b)) return false;
  return true;
}
