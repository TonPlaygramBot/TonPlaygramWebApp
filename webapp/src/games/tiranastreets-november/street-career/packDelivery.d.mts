import type {PackReceipt} from '../weaponStoreApi';
import type {Player} from '../shared/engine.mjs';
import type {StreetProfile} from './campaignCore.mjs';
export function saveCareerPack(player:Player,profile:StreetProfile,pack:PackReceipt,persist:()=>boolean):boolean;
