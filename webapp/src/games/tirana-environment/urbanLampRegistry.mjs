import {WORLD} from '../tiranastreets/shared/world.mjs';
import {streetLampPlacements} from './urbanLightingCore.mjs';
import {withMappedLamps} from './mappedLampPlacementCore.mjs';
import {onCarriageway,roadsNear,SHOP} from '../tiranastreets/shared/streetLayout.mjs';
import mappedSource from './mappedStreetLampInputs.mjs';
const blocked=(x,z,pad)=>onCarriageway(x,z,pad)||Math.hypot(x-SHOP.x,z-SHOP.z)<=12;
const fallback=streetLampPlacements(WORLD).filter(p=>!blocked(p.x,p.z,.25));
export const LAMPS=withMappedLamps(fallback,mappedSource.features,WORLD,roadsNear,blocked);
