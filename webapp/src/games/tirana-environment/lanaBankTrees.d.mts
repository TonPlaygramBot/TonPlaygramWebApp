import type {CanopyTree} from '../tirana-street-life/canopyRegistry.mjs';
type BankTree=CanopyTree&{baseOffset?:number};
export function seatBankTrees(trees:readonly CanopyTree[]):BankTree[];
export const LANA_TREES:BankTree[];
