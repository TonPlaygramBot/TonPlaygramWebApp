import { DataTexture, LinearFilter, MathUtils, type Material } from 'three';

// One RGBA8 atlas, 4 × 64² texels. Bake linear irradiance ratios on entering
// the room. The room's existing point light still handles moving highlights.
// Coordinates below correspond to the light strips and pendants in the café.
const side = 64;
const falloff = (distance: number, radius: number) => {
  const t = Math.max(0, 1 - (distance * distance) / (radius * radius));
  return t * t;
};

export function bakeCafeLight(night: number, tableX: number, pendantX: number) {
  const pixels = new Uint8Array(side * side * 16);
  const daylight = 1 - MathUtils.clamp(night, 0, 1);
  // A neutral texel is 96. Leave headroom for warm pools underneath the lights.
  function write(i: number, ambient: number, warm: number, window: number) {
    pixels[i] = Math.min(255, Math.round(96 * (ambient + warm + 0.75 * window)));
    pixels[i + 1] = Math.min(255, Math.round(96 * (ambient + 0.76 * warm + 0.9 * window)));
    pixels[i + 2] = Math.min(255, Math.round(96 * (ambient + 0.5 * warm + window)));
    pixels[i + 3] = 255;
  }
  // Axes are separable. Project each strip once per row or column.
  const columns = Array.from({ length: side }, (_, col) => {
    const u = col / (side - 1);
    const x = Math.abs((u - 0.5) * 5.4);
    const along = (u - 0.5) * 6.6;
    return {
      u,
      edge: 1 - 0.46 * falloff(x - 2.7, 0.68),
      service: falloff(x - pendantX, 1),
      table: falloff(x - tableX, 0.91),
      shelf: 1 - MathUtils.smoothstep(Math.abs(along - 0.856), 1.34, 1.6),
      sideLight: 0.65 * daylight * falloff(along - 3.3, 2.6),
      rear: falloff(x - 2.035, 0.56)
    };
  });
  for (let row = 0; row < side; row++) {
    const v = row / (side - 1);
    const z = (v - 0.5) * 6.6;
    const y = v * 3.1;
    const edge = 1 - 0.34 * falloff(z + 3.3, 1.1);
    const tables = falloff(z, 1.04) + falloff(z - 1.715, 1.04);
    const nearGlass = 0.69 * daylight * falloff(z - 3.3, 2.9);
    const bar = falloff(z + 1.42, 1.3);
    const strip = falloff(y - 1.8, 0.34) + falloff(y - 2.426, 0.34);
    const ceiling = 0.56 * falloff(y - 2.83, 0.47);
    const stock = falloff(y - 1.32, 0.29) + falloff(y - 1.82, 0.29) + falloff(y - 2.32, 0.29);
    const rail = 1.15 * falloff(y - 0.91, 0.33);
    const face = falloff(y - 1.28, 1.14);
    for (let col = 0; col < side; col++) {
      const { u, edge: border, service, table, shelf, sideLight, rear } = columns[col];
      const i = 4 * (row * side * 2 + col);
      // Horizontal surfaces, side displays and the counter elevation.
      write(i, 0.71 * border * edge, 0.68 * table * tables + (0.36 + 0.65 * service) * bar, nearGlass);
      write(i + side * 4, 0.59, 1.32 * shelf * strip + ceiling, sideLight);
      write(i + side * side * 8, 0.62, 1.28 * rear * stock + rail + (0.17 + service * 0.47) * face, 0);

      // Upholstery trim. A soft, raised edge and an inset seam fit all sizes.
      const seam = Math.min(u, 1 - u, v, 1 - v);
      const pad =
        1.02 +
        0.24 * v -
        0.44 * falloff(seam, 0.065) +
        0.18 * falloff(seam - 0.063, 0.042) -
        0.105 * falloff(seam - 0.106, 0.04);
      write(i + side * side * 8 + side * 4, pad, 0, 0);
    }
  }
  const texture = new DataTexture(pixels, side * 2, side * 2);
  texture.name = 'cafe-light';
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Panel selection is constant for each face. Preserve the existing material
// projection, instance colour and normal maps. Keep sampling inside each panel.
export function projectCafeLight(material: Material, atlas: DataTexture) {
  const original = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => 'cafe-light-' + key;
  material.onBeforeCompile = (shader, renderer) => {
    original.call(material, shader, renderer);
    shader.uniforms.cafeLight = { value: atlas };
    shader.vertexShader =
      'varying vec2 vCafeUv;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 center = instanceMatrix[3].xyz;
        vec3 point = (instanceMatrix * vec4(position, 1.0)).xyz;
        vec2 panel = vec2(0.0);
        vec2 coord = point.xz / vec2(5.4, 6.6) + 0.5;
        if (abs(center.x) > 2.38 && center.z > -2.7 && center.y < 3.0) {
          panel.x = 1.0;
          coord = vec2(point.z / 6.6 + 0.5, point.y / 3.1);
        } else if (center.z < -1.0 && abs(normal.y) < 0.5) {
          panel.y = 1.0;
          coord = vec2(point.x / 5.4 + 0.5, point.y / 3.1);
        }
        if (abs(center.x) > 1.3 && center.z > -0.89 && center.z < 2.6 &&
            center.y > 0.4 && center.y < 0.83 && length(instanceMatrix[1].xyz) > 0.07) {
          panel = vec2(1.0);
          coord = uv;
        }
        vCafeUv = panel * 0.5 + (0.5 + clamp(coord, 0.0, 1.0) * 63.0) / 128.0;`
      );
    shader.fragmentShader =
      'uniform sampler2D cafeLight;\nvarying vec2 vCafeUv;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= texture2D(cafeLight, vCafeUv).rgb * (255.0 / 96.0);`
      );
  };
}
