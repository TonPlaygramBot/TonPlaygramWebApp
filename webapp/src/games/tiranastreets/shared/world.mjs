import {REVIEWED_WORK_SITES} from '../../tirana-neighbourhood/reviewedWorkSites.mjs';
import {REVIEWED_APARTMENT_WAYS} from '../../tirana-city-source/reviewedApartmentWays.mjs';
import {REVIEWED_ROOF_SITES} from '../../tirana-city-source/reviewedRoofSites.mjs';
import {CENTRAL_RELATION_SHELLS} from '../../tirana-city-source/centralRelationShells.mjs';
import {pikLotiUpperParts} from '../../tirana-tabakeve/pikLotiVolume.mjs';
import {petroGorenjeUpperParts} from '../../tirana-tabakeve/petroGorenjeUpperParts.mjs';
import {OSM_NORTH_WEST_ROOF_INFILL} from '../../tirana-city-source/osmNorthWestRoofInfill.mjs';
import {OSM_SOUTH_ROOF_INFILL} from '../../tirana-city-source/osmSouthRoofInfill.mjs';
import {ROOF_CORROBORATED_BUILDINGS} from '../../tirana-city-source/roofCorroboratedBuildings.mjs';
import {URBAN_MONUMENTS} from '../../tirana-landmarks/urbanMonuments.mjs';
import {ROOFTOP_HEIGHT_ESTIMATES} from './rooftopSiteConfig.mjs';
import {BUSINESS_BUILDING_PARTS} from '../../tirana-city-source/businessBuildingProfiles.mjs';
import {OBSERVED_HEIGHTS} from '../../tirana-city-source/neighbourhoodProfiles.mjs';
import {reviewedBuildingHeight} from '../../tirana-city-source/reviewedBuildingHeights.mjs';
import {VERIFIED_LANDMARK_HEIGHTS} from '../../tirana-city-source/verifiedLandmarkHeights.mjs';
import {OSM_SOUTH_NEIGHBOUR_ROOF_INFILL} from '../../tirana-city-source/osmSouthNeighbourRoofInfill.mjs';
import {cityBase} from '../../tirana-neighbourhood/urbanBase.mjs';
export const WORLD=cityBase();
// Keep rendering and collision on the same visual height; preserve raw source
// provenance instead of changing or inventing an OSM measured-height tag.
WORLD.buildings=WORLD.buildings.map(b=>{const observed=VERIFIED_LANDMARK_HEIGHTS[b.id]||OBSERVED_HEIGHTS[b.id]||ROOFTOP_HEIGHT_ESTIMATES[b.id];return observed?{...b,h:observed.height,originalHeight:b.h,heightBasis:observed.basis,visualHeightSource:observed.source}:reviewedBuildingHeight(b);});

WORLD.buildings.push(...BUSINESS_BUILDING_PARTS, ...ROOF_CORROBORATED_BUILDINGS, ...OSM_SOUTH_ROOF_INFILL, ...OSM_NORTH_WEST_ROOF_INFILL);

// The map uses the same retained square anchors as the static sculptures.
WORLD.landmarks=[...WORLD.landmarks,...URBAN_MONUMENTS.map(({id,name,x,z})=>({id,name,x,z}))];

WORLD.buildings.push(...OSM_SOUTH_NEIGHBOUR_ROOF_INFILL);

// Raised apartment volume only; retain the original ground-level shell.
WORLD.buildings.push(...petroGorenjeUpperParts(WORLD.buildings),...pikLotiUpperParts(WORLD.buildings));
WORLD.buildings.push(...CENTRAL_RELATION_SHELLS);
WORLD.buildings.push(...REVIEWED_APARTMENT_WAYS,...REVIEWED_ROOF_SITES,...REVIEWED_WORK_SITES);
