export const PIK_LOTI_ID: '1227872007';
export const PIK_LOTI_UPPER_ID: 'review:1227872007:street-wing';
export const PIK_LOTI_PHOTO: string;

type Host = {
  id: string | number;
  h: number;
  p: readonly (readonly number[])[];
  neighbourhood?: boolean;
  source?: string;
};
type Point = [number, number];
type StreetWing = {
  id: typeof PIK_LOTI_UPPER_ID;
  sourceId: typeof PIK_LOTI_ID;
  name: 'Hotel Pik Loti';
  p: [Point, Point, Point, Point];
  h: number;
  minHeight: number;
  part: true;
  neighbourhood: true;
  holes: [];
  polygons: null;
  tags: {building: 'hotel'};
  source: string | undefined;
  visualHeightSource: string;
  heightBasis: string;
};

export function pikLotiVolume(buildings: readonly Host[]): StreetWing | null;
export function pikLotiUpperParts(buildings: readonly Host[]): [] | [StreetWing];
