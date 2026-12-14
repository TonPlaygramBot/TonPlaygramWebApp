import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import type {facadeModules} from './facadeCore.mjs';
import {hash} from './placementCore.mjs';

export type ShadeBay=ReturnType<typeof facadeModules>[number];
export type Shade={kind:0|1;tint:number;depth:number};
const cloth=[0xa43b2f,0x285e50,0x315371,0xc17931,0x527d85,0x9f5856];
const timber=[0xaa6844,0x885641,0xb47745,0x84624b];

/** Called only for upper windows with a free lintel from apartmentMounts.
 * A stack shares a finish. Individual neighbours set their own drop. */
export function shadeFor(p:ShadeBay):Shade|undefined{
  const flat=p.flat;
  if(!flat?.sill||flat.row<1||p.model!=='window_bay'||CIVIC_EXTERIORS.has(String(p.buildingId)))return;
  const seed=hash(String(p.buildingId)),band=(seed>>>4)+flat.column;
  const lot=Math.imul((seed>>>12)+flat.row*31+flat.column*157,0x9e3779b1)>>>0;
  if((lot>>>29)===0)return;
  const kind=band%5<2?1:0;
  const palette=kind?timber:cloth;
  return {kind,tint:palette[(seed>>>9)%palette.length],depth:kind?1:[1,.78,.48,1][(lot>>>12)&3]};
}
