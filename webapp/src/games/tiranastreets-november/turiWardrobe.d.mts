import type {Object3D} from 'three';
export type TuriOutfit = 'original' | 'navy' | 'olive' | 'stone';
export type TuriOutfitChoice = Readonly<{id:TuriOutfit;label:string;topSwatch:string;bottomSwatch:string;top:readonly number[];bottom:readonly number[]}>;
export const TURI_OUTFITS:readonly TuriOutfitChoice[];
export const TURI_OUTFIT_KEY:string;
export function normalizeTuriOutfit(value:unknown):TuriOutfit;
export function selectedTuriOutfit():TuriOutfit;
export function selectTuriOutfit(value:unknown):TuriOutfit;
export function prepareTuriWardrobe(root:Object3D, initial?:TuriOutfit):{set(value:TuriOutfit):void};
