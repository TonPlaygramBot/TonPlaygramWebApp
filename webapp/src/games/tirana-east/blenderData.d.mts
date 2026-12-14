type MeshData = {
  /** Y-up vertex positions, normals and linear RGB colours in triples. */
  p: number[];
  n: number[];
  c: number[];
};

type RoofAnchor = {x: number; z: number; height: number};

export const BLENDER: {
  models: Readonly<Partial<Record<string, MeshData>>>;
  roofs: Readonly<Partial<Record<string, RoofAnchor>>>;
};
