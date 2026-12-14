type Listing = {
  id: string;
  buildingId: string;
  name: string;
};

export const ECONOMY_PROPERTIES: readonly (Listing & {
  kind: 'apartment' | 'house' | 'villa';
  price: number;
  stashMagazines: number;
})[];
export const ECONOMY_BANKS: readonly (Listing & {
  kind: 'bank';
  reward: number;
})[];
export const ECONOMY_RESIDENCE_IDS: ReadonlySet<string>;
export const ECONOMY_BUILDING_IDS: ReadonlySet<string>;
