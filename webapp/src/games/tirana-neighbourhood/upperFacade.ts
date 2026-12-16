import type { MeshStandardMaterial } from 'three';

// Art direction follows the existing district profiles. These are game finishes,
// not observations of individual flats. Zero keeps the source glazing intact.
const profiles = ['ali-demi', 'myslym-shyri', 'blloku', 'city-apartment', 'city-retail', 'city-low-rise', 'city-neutral'];

export function facadeFinish(building: { id?: string | number; sourceBuildingId?: unknown; part?: unknown },
  character: { id: string } | null, first?: { y: number; ornament?: boolean }) {
  if (!character || building.sourceBuildingId || building.part) return 0;
  const profile = profiles.indexOf(character.id) + 1;
  if (!profile) return 0;
  let seed = 0;
  for (const c of String(building.id)) seed = (seed * 13 + c.charCodeAt(0)) & 15;
  const ground = first && !(first.ornament ?? first.y >= 3.2);
  return profile * 32 + (ground ? 16 : 0) + seed;
}

// Same integer sequence as the distant wall projection. Each flat keeps its
// own shutter height across streaming, time of day and changes of detail.
export function paneCode(finish: number, column: number, row: number) {
  if (!finish || (row === 0 && (finish & 16))) return 0;
  return (finish & 224) + ((finish * 13 + row * 17 + column * 23) & 31);
}

// Style zero was reserved. Its non-zero codes identify only street panes.
export const streetPaneCode=(finish:number,column:number)=>1+(finish*13+column*23)%31;

export const roomLightGLSL = `
// Both the projected windows and physical panes receive exactly the same
// occupancy and colour. The key is the existing 8-bit cityBay attribute.
vec3 tiranaRoomLight(float bay) {
  float occupied = fract(bay*(bay+1.)/64.);
  return step(.42,occupied)*mix(vec3(1.,.68,.38),vec3(.78,.88,1.),step(.88,occupied));
}
`;

/** Upper-floor relief on the existing panes. No extra maps or draw calls.
 * The alpha returned here is exposed glass, also used for room lighting. */
export const upperPaneGLSL = `
${roomLightGLSL}
// Interpolated normals already account for rotated instances. A flat-shaded
// host has no vNormal and gets the straight-on version of the reveal.
#ifdef FLAT_SHADED
  #define TIRANA_SIGHT vec3(0.,0.,1.)
#else
  #define TIRANA_SIGHT tiranaSight(vViewPosition, vNormal, mat3(viewMatrix))
#endif
vec3 tiranaSight(vec3 toEye, vec3 normalView, mat3 worldToView) {
  vec3 sight = normalize(toEye) * worldToView;
  vec3 outward = normalize(normalView) * worldToView;
  return vec3(dot(sight.xz,vec2(outward.z,-outward.x)), sight.y, abs(dot(outward,sight)));
}
// Intersect the view ray with a recessed room in pane-local units. A
// deeper back wall and broad returns keep the corners visible in motion.
// The same function serves streamed walls, near glass and instances.
vec4 tiranaRoom(vec2 pane, vec2 slope, float seed, float aa) {
  float depth = 1.04 + .37*fract(seed*.34375);
  vec2 extent = vec2(.87+.21*fract(seed*.15625),.74);
  vec2 side = mix(-extent,extent,step(vec2(0.),-slope));
  vec2 uv = pane-.5;
  vec2 travel = abs(side-uv)/max(abs(slope),vec2(.001));
  float distanceIn = min(min(travel.x,travel.y),depth);
  vec2 at = uv - slope*distanceIn;
  vec2 remaining = max(extent-abs(at),vec2(0.));
  float viewAA = clamp(aa*(1.+distanceIn)*2.,.012,.18);
  float back = smoothstep(0.,viewAA,min(remaining.x,remaining.y));
  float sideWall = smoothstep(-viewAA,viewAA,remaining.y-remaining.x);
  float ceiling = smoothstep(.0,.12,at.y);
  float vertical = mix(.21,.73,ceiling);
  float value = mix(mix(vertical,.48,sideWall),.81,back);
  // Dark skirting, a softly lit lintel and an offset doorway on the back wall.
  float doorX = mix(-.43,.43,step(.5,fract(seed*.40625)));
  float doorway = (1.-smoothstep(.205-viewAA,.205+viewAA,abs(at.x-doorX)))
                 *(1.-smoothstep(.18-viewAA,.18+viewAA,at.y));
  float corner = min(min(remaining.x,remaining.y),depth-distanceIn);
  float seam = max(max(remaining.x,remaining.y),depth-distanceIn);
  float edge = remaining.x+remaining.y+depth-distanceIn-seam-corner;
  value *= (.69+.31*smoothstep(0.,.14+viewAA,edge))*(1.-.61*doorway*back);
  value *= .78+.22*smoothstep(-.68,-.56,at.y);
  vec3 plaster = mix(vec3(.086,.079,.062),vec3(.045,.067,.082),fract(seed*.21875));
  return vec4(plaster*value, .17+.96*value);
}
vec4 tiranaPane(vec2 uvPane, vec2 pixel, float style, float seed, vec3 glassBase, vec3 sight) {
  bool slim = style == 3. || style == 5.;
  vec3 framePaint = slim ? vec3(.047,.063,.068) : vec3(.53,.505,.446);
  vec3 slats = style == 2. ? vec3(.135,.212,.18) :
    style == 1. ? vec3(.42,.319,.224) : vec3(.35,.358,.33);
  vec2 edge = .5 - abs(uvPane-.5);
  float aa = max(pixel.x,pixel.y);
  float gap = min(edge.x,edge.y);
  float rim = slim ? .039 : .066;
  float crossbar = min(abs(uvPane.x-.5),abs(uvPane.y-.753));
  float openGlass = smoothstep(rim-aa,rim+aa,gap)
                  * smoothstep(.018-aa,.018+aa,crossbar);
  // Light on the lower sill, darker upper jamb, sky falling off toward street.
  float sky = smoothstep(.24,.72,uvPane.y - .20 * sight.y);
  vec3 tint = glassBase * (.45 + .014*seed) + vec3(.048,.081,.108)*sky;
  // Fixed outer frame, recessed glazing and a deeper curtain track. The
  // jamb on the far side of the opening becomes visible when passing a flat.
  float nearby = 1.-smoothstep(.024,.09,aa);
  vec2 slope = sight.xy / max(.39,sight.z) * nearby;
  vec2 inset = uvPane - slope * (slim ? .036 : .061);
  vec2 room = inset - slope * (slim ? .09 : .11);
  vec2 lip = .5-abs(inset-.5);
  float exposed = smoothstep(rim-aa,rim+aa,min(lip.x,lip.y));
  float transom = smoothstep(.018-aa,.018+aa,abs(inset.y-.753));
  float ceiling = smoothstep(.76-aa,.83+aa,room.y);
  float grazing = 1.-clamp(sight.z,0.,1.);
  tint *= 1.-.28*nearby*ceiling;
  tint += vec3(.052,.089,.112)*grazing*grazing*sky;
  float draw = fract(seed*.28125);
  float interior = 1.;
  if (nearby > .0 && openGlass > .0 && exposed > .0) {
    vec4 surface = tiranaRoom(inset, slope, seed, aa);
    float view = nearby*(1.-.82*grazing*grazing);
    // The sky reflection remains when the interior recedes at a grazing angle.
    tint = mix(tint,tint*.60 + surface.rgb,view);
    interior = mix(1.,surface.a,view);
  }
  float curtain = 0.;
  if (!slim && draw > .26) {
    float folds = .75 + (abs(fract(room.x*12.)-.5)-.25)*(1.-smoothstep(.02,.07,aa));
    float fabric = .5-abs(room.x-.5+.083*(draw-.5));
    curtain = 1.-smoothstep(.17-aa,.17+aa,fabric + .065*room.y - .13*draw);
    tint = mix(tint, vec3(.312,.274,.213)*folds,curtain*.67);
  }
  // Short privacy curtain on selected lower panes. Its rod, hem and
  // gathered linen sit behind the crossbar and move with the room recess.
  if (style == 0. && seed > 12.) {
    float top = .39 + .04*mod(seed,5.);
    float hem = abs(room.y-top);
    float fabric = 1.-smoothstep(top-aa,top+aa,room.y);
    float pleat = abs(fract(room.x*16.)-.5)*(1.-smoothstep(.008,.035,aa));
    float rod = 1.-smoothstep(.006,.012+aa,hem);
    tint = mix(tint,vec3(.37,.36,.30)*(.69+pleat),.8*fabric);
    tint *= 1.-.56*rod;
    curtain=max(curtain,fabric);
  }
  // Thin gasket, inner bevel and a faint second glint just inside the glass.
  // The near reflection slides independently of the fixed outer frame.
  float reveal = min(lip.x,lip.y)-rim;
  float shadow = 1.-smoothstep(.002,.054+aa,reveal);
  float bevel = 1.-smoothstep(.003,.009+aa,abs(reveal-.012));
  float glint = 1.-smoothstep(.02,.055+aa,abs(inset.x-.128-.19*sight.x+.055*inset.y));
  tint *= 1.-nearby*(.41*shadow+.18*(1.-smoothstep(.0,.064,1.-inset.y-rim)));
  tint += nearby*(.072*bevel*step(.5,inset.y)+vec3(.025,.042,.06)*glint*sky)*(1.-curtain*.62);
  // Tinted overlight and a narrow shadow cast by the crosspiece.
  tint *= 1. - .24*(1.-transom)*nearby;
  tint = mix(framePaint*(.35+.23*step(.5,inset.y)),tint,exposed);
  float shade = 0.;
  if (!slim && seed < 16.) {
    float drop = .09 + .043*seed;
    shade = smoothstep(1.-drop-aa,1.-drop+aa,uvPane.y);
    float ridge = (fract(uvPane.y*23.)-.5)*(1.-smoothstep(.009,.028,aa));
    tint = mix(tint,slats*(1.+.34*ridge),shade);
  }
  tint *= .53 + .47*smoothstep(.045,.175,min(edge.x,1.-uvPane.y));
  framePaint *= .64+.36*smoothstep(.004,.038,gap);
  framePaint *= 1.+.31*(1.-smoothstep(.0,rim,uvPane.y));
  return vec4(mix(framePaint,tint,openGlass),openGlass*exposed*(1.-shade)*(1.-.46*curtain)*mix(interior,1.,curtain));
}
`;

/** Shared by the indexed city quads, regional close geometry and Racing
 * instances. Chain the existing room illumination, including at night. */
export function installUpperGlass(material: MeshStandardMaterial, lightUpperOnly = false) {
  if (material.userData.upperGlass) return material;
  material.userData.upperGlass = true;
  // The central indexed batch mixes previously unlit ribbons with apartment
  // windows. Register the batch for atmosphere updates but mask those ribbons.
  if (lightUpperOnly) material.userData.environmentWindow = true;
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ':tirana-upper-glass-v7:' + lightUpperOnly;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float cityBay;\nvarying vec3 vTiranaPane;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vTiranaPane = vec3(uv,cityBay);
        #ifdef USE_INSTANCING
          vTiranaPane.z *= step(.5,abs(normal.z));
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n#define TIRANA_UPPER_PANES\nvarying vec3 vTiranaPane;\n' + upperPaneGLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 panePixel = max(fwidth(vTiranaPane.xy),vec2(.001));
        float paneDetail = (1.-smoothstep(.035,.15,max(panePixel.x,panePixel.y)))
                          *(1.-smoothstep(30.,130.,length(vViewPosition)));
        float paneMask = 1.;
        if (vTiranaPane.z > .5 && paneDetail > 0.) {
          float code = floor(vTiranaPane.z+.5);
          vec4 pane = tiranaPane(vTiranaPane.xy,panePixel,floor(code/32.),mod(code,32.),diffuseColor.rgb,TIRANA_SIGHT);
          diffuseColor.rgb = mix(diffuseColor.rgb,pane.rgb,paneDetail);
          paneMask = mix(1.,pane.a,paneDetail);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.74,roughnessFactor,paneMask);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=paneMask;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=paneMask;' +
        (lightUpperOnly ? '\ntotalEmissiveRadiance*=step(.5,vTiranaPane.z);' : ''));
  };
  material.needsUpdate = true;
  return material;
}
