import {WORLD} from '../tiranastreets/shared/world.mjs';
import {streetLampPlacements} from './urbanLightingCore.mjs';
import {withMappedLamps} from './mappedLampPlacementCore.mjs';
import {onCarriageway,roadsNear,SHOP} from '../tiranastreets/shared/streetLayout.mjs';
import mappedSource from './mappedStreetLampInputs.mjs';
import {fittedLampBases} from './streetFixtureExclusions.mjs';
import {keepLight,keepLampCollider,siteKey} from './fixturePlacement.mjs';
const blocked=(x,z,pad)=>onCarriageway(x,z,pad)||Math.hypot(x-SHOP.x,z-SHOP.z)<=12;
const fallback=streetLampPlacements(WORLD).filter(p=>!blocked(p.x,p.z,.25));
// The offline compiler needs the complete, pre-exclusion inventory.
export const LAMP_CANDIDATES=withMappedLamps(fallback,mappedSource.features,WORLD,roadsNear,blocked);
// Apply offline offsets once, before any visual or physical layer takes
// ownership. The source candidates remain intact for the next compilation.
export const LAMPS=LAMP_CANDIDATES.filter(keepLight).map(p=>{
  const fitted=p.sourceNodeId==null&&fittedLampBases.get(siteKey(p));
  return fitted?{...p,x:fitted[0],z:fitted[1]}:p;
});
export const LIT_LAMP_IDS=new Set(LAMPS.filter(p=>p.sourceNodeId!=null).map(p=>'node/'+p.sourceNodeId));
// The illuminated and static kit used to both occupy the same source node.
export const keepStaticFixture=p=>p.kind!=='street_lamp'||(keepLampCollider(p)&&!LIT_LAMP_IDS.has(p.id));
