export type PlayerAsset={id:string;url:string};
export type PlayerEntry={id:string;label:string;author:string;licence:string;licenceUrl?:string;source?:string;changes?:string;url?:string;preview?:string;uid?:string};
export const PLAYER_CATALOG:readonly PlayerEntry[];
export function normalizePlayerSelection(id:unknown):'turi'|null;
export function playerAssetFor(id:string,manifest?:{players?:Record<string,unknown>}):PlayerAsset|null;
export function selectPlayerAsset(asset:PlayerAsset):void;
export function selectedPlayerAsset():PlayerAsset;
export function selectedPlayerUrl():string;
export const ORIGINAL_TURI_URL:string;
