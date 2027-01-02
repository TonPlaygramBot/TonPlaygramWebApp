/** Coordinates in the authored source table's X/Z plane. */
type SourcePoint = [x: number, z: number];

type SourceBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

type SourcePocket = {
  center: SourcePoint;
  polygon: SourcePoint[];
  lip: SourcePoint[];
};

type SourceSpots = Record<'black' | 'pink' | 'blue' | 'green' | 'brown' | 'yellow', SourcePoint>;

/** Schema of the native GLB cross-section data consumed by Royal and Career. */
type UploadedTableGeometry = {
  sourceSha256: string;
  clothY: number;
  cushionSliceY: number;
  cushionTopY: number;
  bed: SourceBounds;
  field: SourceBounds;
  cushionContours: SourcePoint[][];
  pockets: SourcePocket[];
  spots: SourceSpots;
};

declare const geometry: UploadedTableGeometry;
export default geometry;
