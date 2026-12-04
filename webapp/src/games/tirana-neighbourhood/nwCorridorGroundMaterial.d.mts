type Point = readonly [number, number] | readonly number[];
export type NorthWestRoad = Readonly<{
  a?: Point; b?: Point; name?: string; way?: string|number;
  bridge?: unknown; tunnel?: unknown; layer?: unknown; covered?: unknown;
  ford?: unknown; walk?: unknown; cycle?: unknown; access?: string; tags?: Readonly<Record<string, string|undefined>>;
}>;
export function nwCorridorGroundMaterialId(road: NorthWestRoad|null|undefined, sidewalk?: boolean): 0|2|4|12|17;
