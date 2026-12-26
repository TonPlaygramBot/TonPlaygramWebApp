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
function plainWallOwner(b, recordedBrick=false) {
  const t=b.tags;
  if (!t || !b.id || b.name || b.part || b.sourceBuildingId || t.name || t['building:part'] ||
    t.shop || t.office || t.craft || t.tourism || t.man_made || t.religion ||
    !canStyleBuilding(recordedBrick?{...b,tags:{...t,'building:material':undefined}}:b) || (b.minHeight||0)!==0) return false;
  const id=String(b.id);
  if (HERO_IDS.has(id) || COMPLETED_BUILDING_IDS.has(id) || DEDICATED_ACCESS_BUILDING_IDS.has(id) ||
    NEIGHBOURHOOD_REFERENCE_PROFILES[id] || AGED_HOUSING_IDS.has(id) || otherShops.has(id) || ARTERIAL_FRONTAGE_HOSTS.has(id) || LOCAL_HOSTS.has(id) ||
    groundRetailHeight(b)>0 || kodraPlasterWall(b)) return false;
  return true;
}

// Existing owner exclusions still apply to explicitly recorded bare brick.
// Only the material-tag check is bypassed, not any named or protected owner.
export function plainRecordedBrickWall(b) {
 const t=b.tags;
 return t?.['building:material']==='brick'&&plainWallOwner(b,true);
}

// Same protected-owner gate for the original explicit uncolored stone class.
export function plainRecordedStoneWall(b) {
 const t=b.tags;
 return t?.['building:material']==='stone'&&plainWallOwner(b,true);
}

// Preserve all existing owner exclusions for explicitly recorded bare concrete.
export function plainRecordedConcreteWall(b) {
 const t=b.tags;
 return t?.['building:material']==='concrete'&&plainWallOwner(b,true);
}

export function plainCivilianWall(b) {
  const type=b.tags?.building;
  return (type==='yes'||type==='residential'||type==='apartments')&&plainWallOwner(b);
}

// Anonymous office shells only; this is a representative game finish, not
// a claim about the real facade. Preserve all named, reviewed and owned art.
export function plainOfficeUpperWall(b, rows) {
  const t=b.tags||{},levels=Number(t['building:levels']);
  if(t.building!=='office'||!b.neighbourhood||b.eastern||!Number.isInteger(levels)||levels<2||levels>8||levels!==rows.length||
     !Number.isFinite(b.h)||b.h/levels<2.6||b.h/levels>4.8||!Array.isArray(b.p)||b.p.length<3||b.p.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)))||b.holes?.length||b.roofHeight||
     b.reviewedWall!=null||b.reviewedElevation!=null||b.reviewedCentralRelation||b.originalHeight!=null||b.visualLevels!=null||b.siteUnderConstruction||
     (b.roofShape&&b.roofShape!=='flat')||(t['roof:shape']&&t['roof:shape']!=='flat')||
     Object.keys(t).some(k=>(k.startsWith('roof:')&&k!=='roof:shape')||k.startsWith('addr:')||
       ['name','official_name','operator','brand','emergency','police','security','access','government','healthcare','military','historic','amenity','building:min_level','building:colour','building:color','building:material','facade:colour','facade:color','facade:material','entrance'].includes(k))||
     rows.some((r,i)=>!Number.isFinite(r.y+r.height)||r.height<.8||r.height>2.3||r.y-r.height/2<.2||r.y+r.height/2>b.h-.2||
       (i>0&&r.y-r.height/2<rows[i-1].y+rows[i-1].height/2+.20)))return false;
  return plainWallOwner(b);
}
