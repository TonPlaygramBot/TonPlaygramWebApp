import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bundledFlagUrl } from '../tirana-city-source/InstitutionLayer';
import { FLAG_RATIOS } from '../tirana-city-source/flagRatios.mjs';
import { SQUARE_FLAGS } from './squareGarden.mjs';

function pole(height: number) {
  const diameter = height > 20 ? .35 : .24;
  const parts = [
    new T.CylinderGeometry(.075, diameter / 2, height - .22, 12).translate(0, height / 2, 0),
    new T.CylinderGeometry(.27, .32, .14, 16).translate(0, .07, 0),
    new T.CylinderGeometry(diameter / 2, .248, .17, 16).translate(0, .222, 0),
    new T.SphereGeometry(.105, 12, 8).translate(0, height - .105, 0)
  ];
  const result = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return result;
}

// Model a single shared pose. The hoist stays pinned to the mast and the
// fabric gathers towards the free edge without stretching the eagle artwork.
function cloth() {
  const plane = new T.PlaneGeometry(1, 1, 24, 12);
  const {position, uv} = plane.attributes;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i);
    const ripple = .053 * Math.sin(10.8*u + 2.2*v) + .017 * Math.sin(21*u - 3*v);
    position.setXYZ(i, .87*u - .042*v*u, -v / FLAG_RATIOS.AL - .3*u*u + .026*u*Math.sin(10*u), u*ripple);
  }
  plane.computeVertexNormals();
  return plane;
}

export class SquareFlags {
  readonly group = new T.Group();
  private readonly metal = new T.MeshStandardMaterial({color: 0xbac1c7, roughness: .41, metalness: .46});
  private readonly fabric = new T.MeshStandardMaterial({side: T.DoubleSide, roughness: .94, visible: false});
  private readonly geometries = new Set<T.BufferGeometry>();
  private retired = false;

  constructor(sites: typeof SQUARE_FLAGS) {
    this.group.name = 'Tirana:Skenderbej-national-flags';
    const sheet = cloth();
    this.geometries.add(sheet);
    for (const {id, x, z, height, width} of sites) {
      const mast = new T.Mesh(pole(height), this.metal);
      this.geometries.add(mast.geometry);
      mast.name = 'Tirana:flagpole:node/' + id;
      mast.position.set(x, 0, z);
      mast.rotation.y = -1.92;
      const flag = new T.Mesh(sheet, this.fabric);
      flag.position.set(.08, height - .28, 0);
      flag.scale.setScalar(width);
      flag.name = 'AL';
      mast.add(flag);
      this.group.add(mast);
    }
    if (typeof document !== 'undefined') {
      new T.TextureLoader().load(bundledFlagUrl('AL'), texture => {
        if (this.retired) { texture.dispose(); return; }
        texture.colorSpace = T.SRGBColorSpace;
        this.fabric.map = texture;
        this.fabric.needsUpdate = true;
        this.fabric.visible = true;
      });
    }
  }

  retire() { this.retired = true; }

  dispose() {
    this.retire();
    for (const geometry of this.geometries) geometry.dispose();
    this.geometries.clear();
    this.fabric.map?.dispose();
    this.fabric.dispose();
    this.metal.dispose();
    this.group.clear();
    this.group.removeFromParent();
  }
}
