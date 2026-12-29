import type {NPC} from '../shared/engine.mjs';
import type {HumanAsset} from '../street-career/humanRoster.mjs';
export const ROYALE_HUMANS:readonly HumanAsset[];
export const ROYALE_RESERVES:readonly HumanAsset[];
export const ROYALE_CATALOGUE:readonly HumanAsset[];
export function royaleAppearance(actor:NPC):NPC;
