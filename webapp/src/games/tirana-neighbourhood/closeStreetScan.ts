import {ASPHALT_SHOULDER_GLSL} from './asphaltShoulder';
import type { MeshStandardMaterial, WebGLRenderer } from 'three';

type Program = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

// No new texture views. Each material reuses its resident CC0 diffuse, normal
// and roughness channels. Distances are in metres from the camera.
export function closeStreetRange(preset: 'high' | 'balanced' | 'battery') {
  return preset === 'high' ? 17 : preset === 'balanced' ? 6 : 0;
}

const guard = '#if defined(USE_MAP) && defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_ROUGHNESSMAP)';

// Keep the existing concrete grid but use a metric recess, not a percentage
// of the slab. Tilt its two lips in opposite directions in the same UV frame.
const concreteSeam = `
  if (abs(vCorridorMaterial.x-19.) < .5 && closeStreetRange > 0.) {
    float weight = closeStreetWeight(metresAA,vec2(0.));
    if (weight > 0.) {
      vec2 gap = (fract(uv+.5)-.5)*tile;
      vec2 spread = .5*metresAA;
      vec2 cut = 1.-smoothstep(.003-spread,.006+spread,abs(gap));
      line = mix(line,cut,weight);
      vec2 lip = 1.-smoothstep(.001-spread,.005+spread,abs(abs(gap)-.009));
      scanBevel = -.36*sign(gap)*lip*(1.-smoothstep(vec2(.004),vec2(.018),metresAA));
    }
  }
`;

// The Poly Haven concrete_pavement scan has 3 by 6 staggered blocks. Sample
// one inset face per existing stone, preserving the corridor's bond, bevels
// and colour. Use the smooth metric derivatives, never the atlas jump, for LOD.
const paving = `
  vec2 scanMetres = vPaving.xy;
  vec2 scanDx = dFdx(scanMetres), scanDy = dFdy(scanMetres);
  vec2 scanSign = vec2(1.,orientation);
  bool mappedWalk = abs(surfaceId-19.) < .5 || abs(surfaceId-21.) < .5;
  bool scannedBlock = slab || pavers || mappedWalk;
  float scanWeight = scannedBlock && scanTile.x > 0.
    ? closeStreetWeight(scanDx,scanDy) : 0.;
  vec2 scanUv = vec2(0.);
  if (scanWeight > 0.) {
    // Match the two existing courses in tiranaPavingEdge, including the
    // shorter setts behind the coping. Never stamp a kerb on a free path.
    float lateral = vCorridorMaterial.y/48.;
    if (attached && lateral < .352) {
      // The cast slab underneath stops at the two separate edge courses.
      scanBevel = vec2(0.);
      bool coping = lateral < .195;
      scanTile = coping ? vec2(.96,.195) : vec2(.205,.157);
      scanBond = vec2(vPaving.x,lateral-(coping ? 0. : .195))/scanTile;
    }
    vec2 cell = floor(scanBond);
    float row = mod(cell.y + 2.*cell.x,6.);
    float column = mod(cell.x + cell.y,3.) + .5*mod(row,2.);
    // Use less of the face on narrow blocks so the aggregate stays at
    // walking scale. Flip both gradients and tangent slopes with the face.
    vec2 seed = fract(mat2(.317,.713,-.159,.437)*cell);
    vec2 flip = 1.-2.*step(vec2(.5),seed);
    vec2 extent = min(vec2(.90,.88),scanTile/vec2(.71,.40));
    vec2 inset = vec2(.05,.06)+(vec2(.90,.88)-extent)*seed;
    vec2 span = extent/vec2(3.,6.);
    vec2 face = .5+flip*(fract(scanBond)-.5);
    scanUv = (vec2(column,row)+inset)/vec2(3.,6.) + face*span;
    scanSign *= flip;
    scanDx *= scanSign*span/scanTile;
    scanDy *= scanSign*span/scanTile;
    vec3 stone = textureGrad(map,scanUv,scanDx,scanDy).rgb;
    float grain = clamp(dot(stone,vec3(.2126,.7152,.0722)) / .18491,.40,1.82);
    // Match the measured mean of the existing 23% lightened mapped finish.
    vec3 neutral = mappedWalk ? vec3(.397,.367,.335) : vec3(.315,.294,.267);
    vec3 base = diffuse*neutral*(1.+(grain-1.)*1.42);
    diffuseColor.rgb = mix(diffuseColor.rgb,base,scanWeight);
  }
`;

// The five-metre asphalt tile also contains a hairline fissure around 50%
// of its width. Only use the clean aggregate at 21–46% for close detail.
// A slight shear avoids perfect reflection pairs at each mirrored boundary.
const asphalt = `
  const mat2 scanAxes = mat2(.8,.77,-.6,.67);
  vec2 worldDx = dFdx(vUrbanSurface), worldDy = dFdy(vUrbanSurface);
  float lateral = vCorridorMaterial.y/127.-1.;
  vec2 lateralDelta = vec2(dFdx(lateral),dFdy(lateral));
  vec2 scanMetres = scanAxes*vUrbanSurface;
  vec2 scanDx = dFdx(scanMetres), scanDy = dFdy(scanMetres);
  bool mineralRoad = concreteRoad || compactedRoad;
  float scanWeight = vStreetBands > .5 || mineralRoad
    ? closeStreetWeight(scanDx,scanDy)*(1.-.46*blend) : 0.;
  vec2 scanUv = vec2(0.), scanSign = vec2(1.);
  float polish = 0., sediment = 0.;
  if (scanWeight > 0.) {
    // Use the measured mean of the inset as unity. The existing mineral
    // palettes keep their own colour, broad weathering and joint layout.
    float metres = concreteRoad ? 1.53 : compactedRoad ? 3.15 : 1.85;
    vec2 fine = scanMetres/metres;
    float phase = mod(fine.x/.25,2.);
    scanSign.x = 1.-2.*step(1.,phase);
    scanUv = vec2(.21+.25*(1.-abs(phase-1.)),fine.y);
    scanDx *= scanSign/metres;
    scanDy *= scanSign/metres;
    vec3 stone = textureGrad(map,scanUv,scanDx,scanDy).rgb;
    float grain = dot(stone,vec3(.2126,.7152,.0722)) / .11122;
    // The existing wheel paths and sealed repairs wear down the exposed
    // aggregate. Carry their finish through to the finer grain and relief.
    if (vStreetBands > .5) polish = 1.-smoothstep(.83,.98,trafficWear.y);
    float contrast = concreteRoad ? .43 : compactedRoad ? .93 : .84-.39*polish;
    diffuseColor.rgb *= mix(1.,clamp(grain,.48,1.96),scanWeight*contrast);
    if (vStreetBands > .5 && abs(lateral) > .70) {
      sediment = tiranaAsphaltShoulder(vUrbanSurface,worldDx,worldDy,lateral,lateralDelta,
        grain,scanWeight,diffuseColor.rgb);
    }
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
    vec2 scanBevel = vec2(0.);
    ${pavement ? 'vec2 scanTile=vec2(0.), scanBond=vec2(0.);' : ''}
    float closeStreetWeight(vec2 dx,vec2 dy) {
      if (closeStreetRange <= 0.) return 0.;
      float footprint = max(length(dx),length(dy));
      float distanceFade = 1.-smoothstep(closeStreetRange*.42,closeStreetRange,length(vViewPosition));
      return distanceFade*(1.-smoothstep(.006,.034,footprint));
    }`).replace('/* close-street-concrete */', `\n${guard}\n${concreteSeam}\n#endif`);
  if (pavement) {
    fragment = fragment
      .replace('/* close-street-bond */', 'scanTile=tile; scanBond=uv;')
      .replace('/* close-street-walk-normal */', `
        ${guard}
          // Remove the old atlas joints along with their diffuse image.
          if (mappedWalk) normal = mix(normal,pavementUp,scanWeight);
          // The new cut follows the real slab. Remove the residual normal
          // map of the atlas grid when its old colour is fully replaced.
          else if (slab || pavers) normal = mix(normal,pavementUp,scanWeight);
        #endif`)
      .replace('/* close-street-face */', `\n${guard}\n${paving}\n#endif`);
  } else {
    fragment = fragment
      .replace('/* asphalt-shoulder */', ASPHALT_SHOULDER_GLSL)
      .replace('#include <alphatest_fragment>', `$&\n${guard}\n${asphalt}\n#endif`);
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
            : 'roughnessFactor+roughness*((sampleRough-.76767)*.51+.14*sediment)'};
          roughnessFactor = mix(roughnessFactor,clamp(response,roughness*.76,roughness),scanWeight);
        }
      #endif`)
    .replace('#include <clearcoat_normal_fragment_begin>', `
      ${guard}
        if (scanWeight > 0.) {
          vec2 relief = (textureGrad(normalMap,scanUv,scanDx,scanDy).xy*2.-1.)*scanSign;
          ${pavement ? '' : 'relief = transpose(scanAxes)*relief;'}
          float strength = ${pavement ? '2.4' : 'concreteRoad ? 1.25 : compactedRoad ? 2.6 : 1.9-.78*polish+.50*sediment'};
          vec2 bevel = scanBevel${pavement ? '*vec2(1.,orientation)' : ''};
          normal = normalize(normal + tbn*vec3((relief*normalScale*strength+bevel)*scanWeight,0.));
        }
      #endif
      #include <clearcoat_normal_fragment_begin>`);
}
