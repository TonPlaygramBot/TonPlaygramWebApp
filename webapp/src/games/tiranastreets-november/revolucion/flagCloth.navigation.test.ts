import { describe, expect, it } from 'vitest';
import { Mesh, MeshLambertMaterial, Raycaster, Vector3 } from 'three';
import { flagCloth } from './flagCloth';

describe('SHSHVT crowd flag', () => {
  it('prints the crest left to right from either side of the waving cloth in one draw', () => {
    const banner = new Mesh(flagCloth(), new MeshLambertMaterial());
    const points = banner.geometry.getAttribute('position');
    for (let i=0; i<points.count; i++) {
      points.setZ(i, .1*Math.sin(points.getX(i)*6 + points.getY(i)));
    }
    expect(banner.geometry.groups).toHaveLength(0);
    for (const side of [1,-1]) {
      const sample = (x:number) => {
        const hits = new Raycaster(new Vector3(side*x, .08, side), new Vector3(0,0,-side))
          .intersectObject(banner);
        expect(hits).toHaveLength(1);
        return hits[0].uv!.x;
      };
      expect(sample(-.27)).toBeLessThan(.5);
      expect(sample(.27)).toBeGreaterThan(.5);
    }
    banner.geometry.dispose();
    banner.material.dispose();
  });
});
