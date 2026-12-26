import type { MeshStandardMaterial, WebGLRenderer } from 'three';

type Program = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

// No new texture views. Each material reuses its resident CC0 diffuse, normal
// and roughness channels. Distances are in metres from the camera.
export function closeStreetRange(preset: 'high' | 'balanced' | 'battery') {
  return preset === 'high' ? 17 : preset === 'balanced' ? 6 : 0;
}

const guard = '#if defined(USE_MAP) && defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_ROUGHNESSMAP)';

// The Poly Haven concrete_pavement scan has 3 by 6 staggered blocks. Sample
// one inset face per existing stone, preserving the corridor's bond, bevels
// and colour. Use the smooth metric derivatives, never the atlas jump, for LOD.
const paving = `
  vec2 scanMetres = vPaving.xy;
  vec2 scanDx = dFdx(scanMetres), scanDy = dFdy(scanMetres);
  vec2 scanSign = vec2(1.,orientation);
  bool scannedBlock = slab || (surfaceId > 26.5 && surfaceId < 28.5);
  float scanWeight = scannedBlock && vCorridorMaterial.y > 17.5 && scanTile.x > 0.
    ? closeStreetWeight(scanDx,scanDy) : 0.;
  vec2 scanUv = vec2(0.);
  if (scanWeight > 0.) {
    vec2 cell = floor(scanBond);
    float row = mod(cell.y + 2.*cell.x,6.);
    float column = mod(cell.x + cell.y,3.) + .5*mod(row,2.);
    vec2 inset = vec2(.05,.06);
    vec2 span = (1.-2.*inset)/vec2(3.,6.);
    scanUv = (vec2(column,row)+inset)/vec2(3.,6.) + fract(scanBond)*span;
    scanDx *= scanSign*span/scanTile;
    scanDy *= scanSign*span/scanTile;
    vec3 stone = textureGrad(map,scanUv,scanDx,scanDy).rgb;
    float grain = clamp(dot(stone,vec3(.2126,.7152,.0722)) / .18491,.40,1.82);
    vec3 base = diffuse*vec3(.315,.294,.267)*(1.+(grain-1.)*1.42);
    diffuseColor.rgb = mix(diffuseColor.rgb,base,scanWeight);
  }
`;

// The existing five-metre road scan supplies broad cracks. A second, finer
// projection uses only the uninterrupted binder between them (21% to 55% of
// the scan width). Mirror across X and rotate the gradient and normal with it.
const asphalt = `
  const mat2 scanAxes = mat2(.8,.6,-.6,.8);
  vec2 scanMetres = scanAxes*vUrbanSurface;
  vec2 scanDx = dFdx(scanMetres), scanDy = dFdy(scanMetres);
  float scanWeight = vStreetBands > .5 && !concreteRoad && !compactedRoad
    ? closeStreetWeight(scanDx,scanDy)*(1.-blend) : 0.;
  vec2 scanUv = vec2(0.), scanSign = vec2(1.);
  if (scanWeight > 0.) {
    vec2 fine = scanMetres/1.85;
    float phase = mod(fine.x/.34,2.);
    scanSign.x = 1.-2.*step(1.,phase);
    scanUv = vec2(.21+.34*(1.-abs(phase-1.)),fine.y);
    scanDx *= scanSign/1.85;
    scanDy *= scanSign/1.85;
    vec3 stone = textureGrad(map,scanUv,scanDx,scanDy).rgb;
    float grain = dot(stone,vec3(.2126,.7152,.0722)) / .11024;
    diffuseColor.rgb *= mix(1.,clamp(grain,.48,1.96),scanWeight*.84);
  }
`;

export function applyCloseStreetScan(
  shader: Program, renderer: WebGLRenderer, pavement: boolean, range: { value: number }
) {
  const caps = renderer?.capabilities;
  if (!caps?.isWebGL2 || caps.precision !== 'highp' || !(caps.maxTextures >= 16)) return;

  shader.uniforms.closeStreetRange = range;
  let fragment = shader.fragmentShader.replace('#include <common>', `#include <common>
    uniform float closeStreetRange;
    ${pavement ? 'vec2 scanTile=vec2(0.), scanBond=vec2(0.);' : ''}
    float closeStreetWeight(vec2 dx,vec2 dy) {
      if (closeStreetRange <= 0.) return 0.;
      float footprint = max(length(dx),length(dy));
      float distanceFade = 1.-smoothstep(closeStreetRange*.42,closeStreetRange,length(vViewPosition));
      return distanceFade*(1.-smoothstep(.006,.034,footprint));
    }`);
  if (pavement) {
    fragment = fragment
      .replace('/* close-street-bond */', 'scanTile=tile; scanBond=uv;')
      .replace('/* close-street-face */', `\n${guard}\n${paving}\n#endif`);
  } else {
    fragment = fragment.replace('#include <alphatest_fragment>', `$&\n${guard}\n${asphalt}\n#endif`);
  }
  // Modulate the current weather's response. A dry binder stays matte,
  // while rain can still lower both roughness and visible normal relief.
  shader.fragmentShader = fragment
    .replace('#include <metalnessmap_fragment>', `$&
      ${guard}
        if (scanWeight > 0.) {
          float sampleRough = textureGrad(roughnessMap,scanUv,scanDx,scanDy).g;
          float response = ${pavement
            ? 'roughness*(.96+(sampleRough-.862)*1.3)'
            : 'roughnessFactor+roughness*(sampleRough-.769)*.51'};
          roughnessFactor = mix(roughnessFactor,clamp(response,roughness*.76,roughness),scanWeight);
        }
      #endif`)
    .replace('#include <clearcoat_normal_fragment_begin>', `
      ${guard}
        if (scanWeight > 0.) {
          vec2 relief = (textureGrad(normalMap,scanUv,scanDx,scanDy).xy*2.-1.)*scanSign;
          ${pavement ? '' : 'relief = transpose(scanAxes)*relief;'}
          normal = normalize(normal + tbn*vec3(relief*normalScale*scanWeight*${pavement ? '2.4' : '1.9'},0.));
        }
      #endif
      #include <clearcoat_normal_fragment_begin>`);
}
