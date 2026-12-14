import * as T from 'three';
import type { Track } from './simulation.mjs';
import { roadBumps, roadHeight, ROAD_SURFACE_Y } from './roadFeel.mjs';
import {surfaceHeight} from './racingSurface.mjs';

/** One mesh, with the exact same height profile used by the four tyres. */
export function createRoadBumpLayer(track: Track) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const amber = new T.Color('#ffbf3d'), orange = new T.Color('#ff793d');
  const dark = new T.Color('#232a30'), reflector = new T.Color('#fff4c6');
  const bumps = roadBumps(track);
  for (const bump of bumps) {
    const s = Math.sin(bump.yaw), c = Math.cos(bump.yaw);
    const paint = bump.corner ? orange : amber;
    // Arrows are strips of the actual rubber surface. Warp the grid in
    // plan view only, preserving the exact entrance, crest and exit rows.
    const sections = Math.max(1, Math.round(bump.width / 3.2));
    const columns = sections * 4 + 2;
    const shoulder = Math.min(.48,bump.width*.12);
    const widthAt = (i:number) => i===0 ? -bump.width/2 : i===columns ? bump.width/2
      : ((i-1)/(columns-2)-.5)*(bump.width-2*shoulder);
    const arrowAt = (i:number) => i===0||i===columns ? 0 : 1-Math.abs((i-1)%4-2)*.5;
    for (let along = 0; along < 20; along++) for (let across = 0; across < columns; across++) {
      const base = positions.length / 3;
      const end = across===0 || across===columns-1;
      const stripe = along%10 >= 3 && along%10 <= 5;
      const color = end ? (along%4<2 ? dark : paint) :
        along===9 || along===10 ? reflector : stripe ? paint : dark;
      for (const [du, dv] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const row = along+du, column = across+dv;
        const offset = (arrowAt(column)-.5) * Math.min(row%10,10-row%10) * .55;
        const u = ((row+offset)/20-.5) * bump.length;
        const v = widthAt(column);
        const x = bump.x + s * u + c * v, z = bump.z + c * u - s * v;
        positions.push(x, surfaceHeight(track,x,z)+ROAD_SURFACE_Y + .006 + roadHeight([bump], x, z), z);
        colors.push(color.r, color.g, color.b);
      }
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: T.DoubleSide }));
  mesh.name = 'Striped road humps'; mesh.receiveShadow = true;
  return mesh;
}
