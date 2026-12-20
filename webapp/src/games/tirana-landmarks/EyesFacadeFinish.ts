import * as THREE from 'three';

type EyesSurface = 'glass' | 'slate' | 'gold';

/** Reference: the project's glazed cells and prismatic purple/yellow aluminium.
 * Refinish the original batches; the game's simplified massing remains intact. */
export function eyesFacadeMaterial(surface: EyesSurface) {
  const glazing = surface === 'glass';
  const prism = surface === 'gold';
  const material = new THREE.MeshStandardMaterial(glazing
    ? { color: 0x78898c, roughness: .29, metalness: .28 }
    : { color: prism ? 0x49404b : 0x49464d, roughness: prism ? .48 : .58, metalness: prism ? .42 : .28 });
  material.name = 'Tirana:Eyes:' + surface;
  if (!glazing && !prism) return material;

  const sky = { value: new THREE.Vector2(1, 0) };
  material.userData.eyesSky = sky;
  material.customProgramCacheKey = () => 'tirana-eyes-finish-v1:' + surface;
  material.onBeforeCompile = shader => {
    shader.uniforms.tiranaEyesSky = sky;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 tiranaEyesSky;')
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        float eyesFace = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float eyesGlance = 1. - eyesFace;
        ${prism ? `// A restrained warm shift on the existing prismatic fins only.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.25, .19, .085),
          .54 * smoothstep(.52, .95, eyesGlance) * tiranaEyesSky.x);` : ''}
      `)
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 eyesRay = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        float eyesHorizon = smoothstep(-.4, .46, eyesRay.y);
        vec3 eyesClear = mix(vec3(.38, .35, .32), vec3(.43, .61, .80), eyesHorizon);
        vec3 eyesWeather = mix(eyesClear, vec3(.52, .54, .55), tiranaEyesSky.y * .73);
        // Approximate diffuse sky/ground reflection; no additional capture pass.
        float eyesFresnel = .039 + .34 * pow(eyesGlance, 5.);
        reflectedLight.indirectSpecular += eyesWeather * eyesFresnel *
          ${glazing ? '.59' : '.19'} * tiranaEyesSky.x;
      `);
  };
  return material;
}

export function updateEyesFacadeSky(material: THREE.MeshStandardMaterial, daylight: number, cloud: number) {
  const sky = material.userData.eyesSky as { value: THREE.Vector2 } | undefined;
  sky?.value.set(THREE.MathUtils.clamp(daylight, 0, 1), THREE.MathUtils.clamp(cloud, 0, 1));
}
