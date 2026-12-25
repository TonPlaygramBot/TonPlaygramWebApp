import * as THREE from 'three';

// A render-only finish for the existing baked wheel colors. Dark rubber stays
// matte while bright hub metal catches light. Dust in the baked color reduces
// the metal's sheen naturally. No new textures, vertex data or mesh groups.
export function createFleetWheelFinish() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.63, metalness: 0.19
  });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
          float fleetWheelMetal = smoothstep(0.035, 0.18,
            dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
          roughnessFactor = mix(0.86, 0.46, fleetWheelMetal);
        #endif
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
          metalnessFactor = mix(0.02, 0.34, fleetWheelMetal);
        #endif
      `);
  };
  material.customProgramCacheKey = () => 'fleet-wheel-finish-v1';
  return material;
}
