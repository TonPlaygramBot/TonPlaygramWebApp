export const WEAPON_QUICK_LIMIT: 4;
export const WEAPON_QUICK_PREFS: string;
export function cleanWeaponPins(value:unknown):string[];
export function loadWeaponPins():string[];
export function saveWeaponPins(pins:readonly string[]):void;
export function toggleWeaponPin(pins:readonly string[],id:string):string[];
export function quickWeaponSlots<T extends {id:string;category?:string}>(weapons:readonly T[],selected:string,pins:readonly string[]):T[];
