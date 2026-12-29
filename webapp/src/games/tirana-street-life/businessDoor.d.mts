import type { WindowPlan } from './shopWindows.mjs';
export type BusinessKind =
  | 'cafe'
  | 'dining'
  | 'bar'
  | 'bakery'
  | 'gelato'
  | 'grocery'
  | 'produce'
  | 'deli'
  | 'pharmacy'
  | 'cosmetics'
  | 'barber'
  | 'apparel'
  | 'footwear'
  | 'florist'
  | 'tech'
  | 'books'
  | 'jewellery'
  | 'workshop'
  | 'cycle'
  | 'automotive'
  | 'garage'
  | 'car_wash'
  | 'sports'
  | 'home'
  | 'lodging'
  | 'clinic'
  | 'finance'
  | 'office';
export type BusinessSite = {
  id: string;
  kind: string;
  shop?: string | null;
  name?: string | null;
  street?: string;
  x: number;
  z: number;
  yaw: number;
  width?: number;
  buildingId?: string | number | null;
};
export type BusinessDoor = Pick<BusinessSite, 'id' | 'x' | 'z'> & {
  kind: BusinessKind;
  trade: string;
  name: string;
  street: string;
  nx: number;
  nz: number;
  halfWidth?: number;
};
export function businessKind(site: BusinessSite): BusinessKind | undefined;
export function careerWindowPlan(
  site: BusinessSite & import('./shopWindows.mjs').ShopSite,
  parts: import('./streetModels.mjs').StreetPart[]
): WindowPlan | undefined;
export function businessDoor(
  site: BusinessSite,
  plan: WindowPlan | undefined,
  scale?: number
): BusinessDoor | undefined;
export function doorDistance(door: BusinessDoor, player: { x: number; z: number }): number;
export function unitTwoDoor(
  reviewed: ReadonlyArray<import('../tirana-tabakeve/petroMarketRow.mjs').MarketBay>
): BusinessDoor | undefined;
