export const NEUTRAL_DETAIL_PAIR_IDENTITIES:readonly string[];
export function neutralDetailPairPartner(identity:unknown):string|null;
export function neutralDetailPairAllowed(device?:{memory?:number;cores?:number;saveData?:boolean}):boolean;
export function browserNeutralDetailPairAllowed():boolean;
