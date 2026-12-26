import * as T from 'three';
import type {ModelData} from './nativeModels.mjs';

// Unequal masonry courses on the lower shaft seen from Sheshi Skënderbej.
// A repeatable tile covers one side so the joints wrap at the corners.
export function clockStone(weathered = false) {
  const n = 256, pixels = new Uint8Array(n*n*4);
  let state = 1822;
  const random = () => (state = (Math.imul(state,1664525)+1013904223)>>>0) / 4294967296;
  const edges = [0,19,33,51,69,90,105,124,140,156,175,196,213,228,245,256];
  for (let row=1; row<edges.length; row++) {
    const start = edges[row-1], end = edges[row], shift = Math.floor(random()*23);
    for (let a=0,b=0; a<n; a=b) {
      b = a+15+Math.floor(random()*20);
      if (n-b<15) b=n;
      const tone = 205+random()*36;
      for (let y=start; y<end; y++) for (let x=a; x<b; x++) {
        const i = 4*(y*n + (x+shift)%n);
        const joint = x===a || y===start;
        let value = joint ? 128+random()*39 : tone + (random()-.5)*26 + 5*Math.sin((x-y)*.8);
        if (weathered) {
          // Schmitz’s portal close-up shows uneven stone with fine pits, and
          // Lamaj’s full tower shows little tonal contrast between courses.
          // Keep the exact existing tile footprint and shade the joints softly.
          const u = (x+shift)%n * Math.PI*2/n, v = y * Math.PI*2/n;
          const mottling = 8*Math.sin(9*u+3*v) + 5*Math.sin(7*u-11*v) + 4*Math.sin(23*u+7*v);
          const chip = Math.sin(39*u+15*v)*Math.sin(31*u-27*v);
          const rounded = x===a+1 || y===start+1;
          const grain = value - (joint ? 147 : tone);
          value = (joint ? 157 : rounded ? 198 : 215) + .45*(tone-205)
            + .65*grain + mottling - (chip > .78 ? 19*chip : 0);
        }
        pixels[i] = pixels[i+1] = pixels[i+2] = Math.min(255, value);
        pixels[i+3] = 255;
      }
    }
  }
  const texture = new T.DataTexture(pixels,n,n);
  texture.name = 'Tirana:clock:stone';
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function clockUVs({positions:p, normals:n}: ModelData['meshes'][number]) {
  const uv = new Float32Array(p.length/3*2);
  for (let i=0, j=0; i<p.length; i+=3, j+=2) {
    // Flat sample for the mouldings and clock surround above the stone shaft.
    if (p[i+1]>19.45 || Math.abs(n[i+1])>.001) {
      uv[j] = uv[j+1] = .03;
    } else {
      uv[j] = .5 + (p[i]*n[i+2] - p[i+2]*n[i])/5.6;
      uv[j+1] = p[i+1]/5.6;
    }
  }
  return new T.BufferAttribute(uv,2);
}
