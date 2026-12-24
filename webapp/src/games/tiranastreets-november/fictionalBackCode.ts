import * as T from 'three';

/** Fictional visual identifiers only. Not personnel or agency records.
 * Keep one allocator per visual scene; renderer eviction does not recycle IDs.
 * Stable for an actor key until scene disposal. No network or gameplay state.
 */
export class FictionalBackCodes {
  private readonly codes = new Map<string, string>();
  private serial = 0;
  codeFor(key: string): string {
    const existing = this.codes.get(key);
    if (existing !== undefined) return existing;
    if (this.serial >= Number.MAX_SAFE_INTEGER) throw new Error('Fictional visual ID space exhausted');
    const code = 'TPG-' + (++this.serial).toString(36).toUpperCase().padStart(4, '0');
    this.codes.set(key, code);
    return code;
  }
  dispose() { this.codes.clear(); this.serial = 0; }
}


// Original simple monoline type shapes for the fictional costume code.
// Coordinates are generic decorative glyphs, not official insignia.
const GLYPHS: Record<string, string> = {
  '0':'1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0','1':'1,1 2,0 2,6|0,6 4,6',
  '2':'0,1 1,0 3,0 4,1 4,2 0,6 4,6','3':'0,0 3,0 4,1 4,2 2,3 4,4 4,5 3,6 0,6',
  '4':'3,6 3,0 0,4 4,4','5':'4,0 0,0 0,3 3,3 4,4 4,5 3,6 0,6',
  '6':'4,0 1,0 0,2 0,5 1,6 3,6 4,5 4,4 3,3 0,3','7':'0,0 4,0 1,6',
  '8':'1,0 3,0 4,1 4,2 3,3 1,3 0,2 0,1 1,0|1,3 3,3 4,4 4,5 3,6 1,6 0,5 0,4 1,3',
  '9':'4,3 1,3 0,2 0,1 1,0 3,0 4,1 4,4 3,6 0,6',
  A:'0,6 2,0 4,6|1,4 3,4',B:'0,6 0,0 3,0 4,1 4,2 3,3 0,3|3,3 4,4 4,5 3,6 0,6',
  C:'4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5',D:'0,6 0,0 2,0 4,2 4,4 2,6 0,6',
  E:'4,0 0,0 0,6 4,6|0,3 3,3',F:'4,0 0,0 0,6|0,3 3,3',
  G:'4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 2,3',H:'0,0 0,6|4,0 4,6|0,3 4,3',
  I:'0,0 4,0|2,0 2,6|0,6 4,6',J:'4,0 4,5 3,6 1,6 0,5',
  K:'0,0 0,6|4,0 0,3 4,6',L:'0,0 0,6 4,6',
  M:'0,6 0,0 2,3 4,0 4,6',N:'0,6 0,0 4,6 4,0',
  O:'1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0',P:'0,6 0,0 3,0 4,1 4,2 3,3 0,3',
  Q:'1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0|2,4 4,6',R:'0,6 0,0 3,0 4,1 4,2 3,3 0,3|2,3 4,6',
  S:'4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5',T:'0,0 4,0|2,0 2,6',
  U:'0,0 0,5 1,6 3,6 4,5 4,0',V:'0,0 2,6 4,0',
  W:'0,0 0,6 2,3 4,6 4,0',X:'0,0 4,6|4,0 0,6',
  Y:'0,0 2,3 4,0|2,3 2,6',Z:'0,0 4,0 0,6 4,6',
};

export function fictionalBackTexture(code: string): T.DataTexture {
  if (!/^TPG-[0-9A-Z]{4,12}$/.test(code)) throw new Error('Invalid fictional game label');
  const width = 128, height = 64, pixels = new Uint8Array(width * height);
  function line(text: string, top: number, scale: number) {
    const start = (width - (6 * text.length - 1) * scale) / 2;
    for (let i = 0; i < text.length; i++) {
      const originX = start + 6 * i * scale + .5 * scale, originY = top + .5 * scale;
      const segments = GLYPHS[text[i]].split('|').flatMap(path => {
        const points = path.split(' ').map(p => p.split(',').map(Number));
        return points.slice(1).map((p,i) => [points[i],p]);
      });
      for (let py = Math.max(0,Math.floor(top)); py < Math.min(height,top+7*scale); py++) {
        for (let px = Math.max(0,Math.floor(originX-scale)); px < Math.min(width,originX+5*scale); px++) {
          const x = (px+.5-originX)/scale, y=(py+.5-originY)/scale;
          let distance = Infinity;
          for (const [a,b] of segments) {
            const dx=b[0]-a[0],dy=b[1]-a[1];
            const t=T.MathUtils.clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy),0,1);
            distance=Math.min(distance,Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy));
          }
          const alpha=Math.round(255*T.MathUtils.clamp((.48-distance)*scale+.5,0,1));
          const index=(height-1-py)*width+px;
          pixels[index]=Math.max(pixels[index],alpha);
        }
      }
    }
  }
  line('TPG', 3, 3);
  const serial = code.slice(4);
  line(serial, 27, Math.max(1, Math.min(5, Math.floor((width - 10) / (6 * serial.length - 1)))));
  const texture = new T.DataTexture(pixels, width, height, T.RedFormat, T.UnsignedByteType);
  texture.colorSpace = T.NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Visual-only printing on the pre-existing rear textile, in its original bind
 * coordinates. Geometry, rig animation, UVs, map assets, positions and draws
 * remain unchanged. Call only on the exact validated authored wardrobe asset.
 * If the named original mesh/material is absent, fail closed; no substitute.
 */
export function attachFictionalBackCode(root: T.Object3D, code: string): (() => void) | undefined {
  const candidates: T.SkinnedMesh[] = [];
  root.traverse(o => {
    if (o instanceof T.SkinnedMesh && o.name === 'Batch_Ballistic_nylon' &&
        !Array.isArray(o.material) && o.material instanceof T.MeshStandardMaterial &&
        o.material.name === 'Ballistic nylon' &&
        o.geometry.getAttribute('position')?.count === 6024) candidates.push(o);
  });
  if (candidates.length !== 1) return;
  const mesh = candidates[0];
  const source = mesh.material as T.MeshStandardMaterial;
  const material = source.clone();
  const texture = fictionalBackTexture(code);
  const beforeCompile = source.onBeforeCompile;
  const cacheKey = source.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    beforeCompile.call(this, shader, renderer);
    shader.uniforms.tpgFictionalBackCode = {value: texture};
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nvarying vec3 tpgBackBind;\nvarying vec3 tpgBackNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntpgBackBind = position;\ntpgBackNormal = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\nuniform sampler2D tpgFictionalBackCode;\nvarying vec3 tpgBackBind;\nvarying vec3 tpgBackNormal;')
      .replace('#include <color_fragment>',
        '#include <color_fragment>\nvec2 tpgBackUv = vec2((0.105-tpgBackBind.x)/0.21,(tpgBackBind.y-1.25)/0.13);\n'
        +'if (tpgBackBind.z < -0.085 && tpgBackNormal.z < -0.8 && all(greaterThanEqual(tpgBackUv,vec2(0.0))) && all(lessThanEqual(tpgBackUv,vec2(1.0)))) {\n'
        +'  float ink = texture2D(tpgFictionalBackCode,tpgBackUv).r;\n'
        +'  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.66),ink);\n}\n');
  };
  material.customProgramCacheKey = () => cacheKey+'|tpgFictionalBackCode-v1';
  material.needsUpdate = true;
  mesh.material = material;
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    if (mesh.material === material) mesh.material = source;
    texture.dispose();
    material.dispose();
  };
}
