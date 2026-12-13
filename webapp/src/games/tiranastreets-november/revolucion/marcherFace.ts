import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The already-loaded volunteer is Quaternius Universal Base Characters (CC0).
// See public/assets/table-tennis/CREDITS.md. Retarget only her facial surfaces
// to the Quaternius modular skeleton. Do this once per cast, not per marcher.
export function marcherFaces(
  source: T.Group | undefined,
  skeleton: T.Skeleton,
  parts: T.BufferGeometry[],
  slots: string[],
  longer: T.BufferGeometry
) {
  if (!source) return;
  const head = skeleton.bones.findIndex(b => b.name === 'Head');
  const neck = skeleton.bones.findIndex(b => b.name === 'Neck');
  const face = source.getObjectByName('Superhero_Female');
  const eyes = source.getObjectByName('Eyes');
  const brows = source.getObjectByName('Eyebrows');
  if (head < 0 || neck < 0 || !(face instanceof T.SkinnedMesh) ||
    !(eyes instanceof T.SkinnedMesh) || !(brows instanceof T.SkinnedMesh)) return;

  source.updateMatrixWorld(true);
  const positions:number[] = [], indices:number[] = [], uv:number[] = [];
  const joints:number[] = [], weights:number[] = [];
  const { smoothstep, lerp } = T.MathUtils;
  const point = new T.Vector3();
  for (const mesh of [face, eyes, brows]) {
    const g = mesh.geometry;
    const triangles = g.getIndex();
    if (!triangles) return;
    const neckJoint = mesh.skeleton.bones.findIndex(b => b.name === 'neck_01');
    const headJoint = mesh.skeleton.bones.findIndex(b => b.name === 'Head');
    if (neckJoint < 0 || headJoint < 0) return;
    const remap = new Int32Array(g.attributes.position.count).fill(-1);
    for (let i = 0; i < remap.length; i++) {
      const bone = g.attributes.skinIndex.getX(i);
      if (mesh === face && bone !== neckJoint && bone !== headJoint) continue;
      // Restore metres after the normalized quantized skin transform.
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      const {x,y,z} = point;
      if (y < 1.484 || Math.abs(x) > .091) continue;
      const collar = 1 - smoothstep(y, 1.53, 1.59);
      const chin = (1 - smoothstep(y, 1.542, 1.59)) * smoothstep(z, .01, .05);
      const height = 1.696 + (y - 1.656) * 1.1 - .026 * collar + .018 * chin;
      const depth = .067 + z * 1.15 - Math.max(0,z - .076) * .48;
      remap[i] = positions.length / 3;
      positions.push(x * lerp(1.18, .94, collar), height, lerp(depth, .087 + z, collar) - .009 * chin);
      const weight = smoothstep(height + Math.max(0,z) * .44, 1.502, 1.628);
      joints.push(head, neck, 0, 0);
      weights.push(weight, 1-weight, 0, 0);

      // Same eight-column palette as the body. Keep highlights within a
      // single column so interpolation cannot pick up another garment colour.
      if (mesh === eyes) {
        const iris = Math.hypot(Math.abs(x) - .035, y - 1.656);
        uv.push(6.5 / 8, .33 + .61 * smoothstep(iris, .0045, .008));
      } else if (mesh === brows) {
        uv.push(3.5 / 8, .49);
      } else {
        const lip = z > .074 && Math.abs(x) < .029 ? 1-smoothstep(Math.abs(y-1.581),.003,.012) : 0;
        const brow = z > .05 ? 1-smoothstep(Math.abs(y-1.657),.006,.023) : 0;
        uv.push(.5 / 8, .54 - .16 * collar - .24 * lip - .09 * brow - .19 * smoothstep(y,1.68,1.74));
      }
    }
    for (let i=0; i<triangles.count; i+=3) {
      const a=remap[triangles.getX(i)], b=remap[triangles.getX(i+1)], c=remap[triangles.getX(i+2)];
      if (a>=0 && b>=0 && c>=0) indices.push(a,b,c);
    }
  }
  const skin = new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  skin.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  skin.setAttribute('skinIndex',new T.Uint8BufferAttribute(joints,4));
  skin.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  skin.setIndex(indices);
  skin.computeVertexNormals();

  const body = parts.filter((part,i) => slots[i] !== 'Eye' && slots[i] !== 'Eyebrows' &&
    !(slots[i] === 'Skin' && part.attributes.position.getY(0) > 1.49));
  const hair = body.indexOf(parts[slots.indexOf('Hair')]);
  if (hair < 0) return;
  const broad = skin.clone();
  const p = broad.attributes.position, shade = broad.attributes.uv;
  for (let i=0; i<p.count; i++) {
    const jaw = smoothstep(p.getY(i),1.515,1.57) * (1-smoothstep(p.getY(i),1.6,1.676));
    p.setX(i,p.getX(i) * (1 + .09 * jaw));
    shade.setY(i,shade.getY(i) - .18 * jaw);
  }
  broad.computeVertexNormals();

  function combine(head:T.BufferGeometry, hairStyle:T.BufferGeometry) {
    const pieces = [...body,head];
    pieces[hair] = hairStyle;
    const result = mergeGeometries(pieces);
    if (!result) return;
    result.userData.hair = {
      start:body.slice(0,hair).reduce((sum,g)=>sum+g.attributes.position.count,0),
      count:body[hair].attributes.position.count
    };
    return result;
  }
  const short = combine(broad,body[hair]);
  const long = combine(skin,longer);
  broad.dispose();
  skin.dispose();
  return {short,long};
}
