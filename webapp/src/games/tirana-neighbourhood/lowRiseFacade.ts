// Single-storey visual treatment. Keep the original floor, projected openings,
// OSM outline and glass size, even on shells with only an estimated height.
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGE_HOSTS} from '../tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_HOSTS} from '../tirana-street-life/districtShops.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {groundRetailHeight} from '../tirana-city-source/shopfrontClimate.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {HERO_IDS} from './assets.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
import {COMPLETED_BUILDING_IDS} from '../tirana-city-completion/buildingRegistry.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../tiranastreets/shared/rooftopSiteConfig.mjs';
import {canStyleBuilding} from './districtBuildingPalette.mjs';
import {facadeFinish} from './upperFacade';
import {kodraPlasterWall} from './kodraPriftit.mjs';

const otherShops = new Set(ADDITIONAL_COMMERCIAL_FRONTAGES.map(s=>String(s.buildingId)));

export type Building = {
  id: string | number; p:number[][]; h:number; minHeight?:number; name?:string;
  special?:string; part?:boolean; sourceBuildingId?:string; tags?:Record<string,string>;
};

// Both wall treatments defer to surveyed, named and separately authored exteriors.
export function plainCivilianWall(b:Building) {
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

// Bit 8 is spare in the packed 9-bit finish. The lower byte is the ordinary
// pane code base, shared with the detailed glass pass. No new vertex buffers.
export const LOW_WALL = 256;
export function lowRiseFinish(b:Building, rows:readonly {y:number;height:number}[]) {
  if (!(b.h>=2.9 && b.h<=4.45) || Number(b.tags?.['building:levels'])>1 ||
    rows.length!==1 || rows[0].y-rows[0].height/2<.53 ||
    b.h-rows[0].y-rows[0].height/2<.36 || !plainCivilianWall(b) || CIVIC_EXTERIORS.has(String(b.id))) return 0;
  // Reuse the existing low-rise pane proportions and blind palette on the
  // one existing tier. No residential use is assigned to generic outlines.
  return LOW_WALL + facadeFinish(b,{id:'city-low-rise'});
}
