import {bindStreetSky, streetSkyGLSL, streetSkyKey} from './streetSky';
import { Vector2, type MeshStandardMaterial } from 'three';

export type StreetGlassWeather={value:Vector2;wetness?:{value:number}};
const clearGlassWeather:StreetGlassWeather={value:new Vector2()};
export const streetGlassWeatherUniform=(m:MeshStandardMaterial):StreetGlassWeather=>
  m.userData.streetGlassWeather??clearGlassWeather;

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
// Per-fragment transfer to the later emissive pass. Keep it independent
// of the exposure mask, which also controls roughness and reflections.
float tiranaRoomTransfer = 1.;
// Both the projected windows and physical panes receive exactly the same
// occupancy and colour. The key is the existing 8-bit cityBay attribute.
vec3 tiranaRoomLight(float bay) {
  float occupied = fract(bay*(bay+1.)/64.);
  return tiranaRoomTransfer*step(.42,occupied)*mix(vec3(1.,.68,.38),vec3(.78,.88,1.),step(.88,occupied));
}
`;

// Reuse the same world-facing sky and street reflection in the close kit.
export const windowReflectionGLSL = `${streetSkyGLSL}
// World-facing horizon proxy: no per-building reflection pass, no new map.
// A pane seen from below reflects sky; from above, darker street mass.
// Angular softening stands in for imperfect exterior glazing, not a mirror.
vec3 tiranaWindowReflection(vec3 ray, float cosine, vec3 room, float coverage) {
  float azimuth = atan(ray.z,ray.x + .00001);
  float blocks = .095 + .043*sin(4.*azimuth+.64) + .028*sin(9.*azimuth-1.1);
  float visibleSky = smoothstep(blocks-.045,blocks+.24,ray.y);
  vec3 skyline = mix(vec3(.025,.028,.027),vec3(.11,.105,.094),smoothstep(-.51,-.04,ray.y));
  vec3 sky = mix(vec3(.31,.32,.31),vec3(.16,.20,.23),smoothstep(.17,.93,ray.y));
  float edge = 1.-clamp(cosine,0.,1.);
  float fresnel = .04+.96*edge*edge*edge*edge*edge;
  // A broad gray sky is diffuse and nearly neutral. At night the incident
  // sky radiance, not the angular Fresnel weight, becomes darker. Keep the
  // street proxy and independently controlled room emission unchanged.
  float overcast = smoothstep(.22,.90,tiranaGlassWeather.x);
  float night = clamp(tiranaGlassWeather.y,0.,1.);
  float skyLuma = dot(sky,vec3(.2126,.7152,.0722));
  sky = mix(sky,vec3(skyLuma),.93*overcast);
  // Neutralize some of the older painted-in sky tone as well. Leave
  // downward street reflections and occluded room/curtain color alone.
  float exposedSky = coverage*smoothstep(.06,.60,ray.y);
  float roomLuma = dot(room,vec3(.2126,.7152,.0722));
  room = mix(room,vec3(roomLuma),.76*overcast*exposedSky*(1.-night));
  // Restrained cool night-sky proxy, brighter toward the horizon.
  // This keeps oblique panes reflective without showing a bright day sky.
  vec3 nightSky = mix(vec3(.025,.031,.043),vec3(.009,.015,.027),smoothstep(.17,.93,ray.y));
  sky = mix(sky,nightSky,night);
  #ifdef TIRANA_REFLECT_SKY
    sky = reflectedStreetSky(ray,sky,coverage*visibleSky,tiranaGlassWeather.x,night);
  #endif
  vec3 exterior = mix(skyline,sky,visibleSky);
  float strength = coverage*(.24+.62*fresnel);
  return mix(room,exterior,strength);
}`;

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
#ifdef TIRANA_STREET_GLASS
  uniform vec2 tiranaGlassWeather; // cloud, night from the existing city clock
  #define TIRANA_RAY_PARAM ,vec3 reflectionRay
  #ifdef FLAT_SHADED
    #define TIRANA_REFLECTED_RAY vec3(0.,0.,1.)
  #else
    #define TIRANA_REFLECTED_RAY (reflect(-normalize(vViewPosition), normalize(vNormal)) * mat3(viewMatrix))
  #endif
  #define TIRANA_STREET_ARGS ,TIRANA_REFLECTED_RAY
${windowReflectionGLSL}
#else
  #define TIRANA_RAY_PARAM
  #define TIRANA_STREET_ARGS
#endif
vec3 tiranaSight(vec3 toEye, vec3 normalView, mat3 worldToView) {
  vec3 sight = normalize(toEye) * worldToView;
  vec3 outward = normalize(normalView) * worldToView;
  return vec3(dot(sight.xz,vec2(outward.z,-outward.x)), sight.y, abs(dot(outward,sight)));
}
#if defined(TIRANA_ROOM_DEPTH) && defined(TIRANA_STREET_GLASS) && !defined(FLAT_SHADED)
// A single analytic room behind both halves of the window. Intersect the
// ray with the first wall, ceiling or floor, in window units. The decoration
// is illustrative, seeded by flat, not a survey of individual interiors.
float tiranaInterior(vec2 inset, vec2 slope, float draw, float aa) {
  vec2 bounds = mix(vec2(-.58,-.53),vec2(1.58,1.34),step(slope,vec2(0.)));
  vec2 hit = abs(bounds-inset)/max(abs(slope),vec2(.001));
  float depth = 1.78+.56*draw;
  float t = min(depth,min(hit.x,hit.y));
  vec2 at = inset-slope*t;
  float blur = .012+aa*(1.+t);
  float side = 1.-smoothstep(0.,blur,1.08-abs(at.x-.5));
  float top = smoothstep(1.34-blur,1.34,at.y);
  float base = 1.-smoothstep(-.53,-.53+blur,at.y);
  // A recessed doorway on the rear wall and soft light under a ceiling rose.
  vec2 door = vec2(abs(at.x-(.11+.78*draw))-.32,at.y-.89);
  float opening = 1.-smoothstep(-blur,blur,max(door.x,door.y));
  float wall = mix(.81-.19*at.y, .21+.09*draw, opening);
  wall = mix(wall,.39+.19*at.y,side);
  vec2 lamp = vec2(at.x-.5,t-.94);
  float r = dot(lamp,lamp);
  float fixture = 1.-smoothstep(.085-blur,.085+blur,sqrt(r));
  float ceilingLight = .34+.56/(1.+5.*r)+1.17*fixture;
  return mix(mix(wall,ceilingLight,top),.19,base);
}
#endif
vec4 tiranaPane(vec2 uvPane, vec2 pixel, float style, float seed, vec3 glassBase, vec3 sight TIRANA_RAY_PARAM) {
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
  // The older painted-in sky term is also incident light, not paint or
  // an occupied-room light. Dim it only for opt-in sky-facing night panes.
  float paintedSkyDaylight=1.;
  #ifdef TIRANA_STREET_GLASS
    paintedSkyDaylight=1.-.84*clamp(tiranaGlassWeather.y,0.,1.)*smoothstep(.06,.60,reflectionRay.y);
  #endif
  vec3 tint = glassBase * (.45 + .014*seed) + vec3(.048,.081,.108)*sky*paintedSkyDaylight;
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
  tint += vec3(.052,.089,.112)*grazing*grazing*sky*paintedSkyDaylight;
  float draw = fract(seed*.28125);
  float curtain = 0.;
  if (!slim && draw > .26) {
    #if defined(TIRANA_STREET_GLASS) && defined(TIRANA_REFLECT_SKY)
    // The folds are on the recessed track. Give each side a slightly
    // different gather and let the weave disappear before it aliases.
    float pleat = (room.x-.5) * (10.+3.*draw) * (.91+.09*room.y);
    float weave = fract(pleat);
    float crest = smoothstep(.04,.39,weave) * (1.-smoothstep(.4,.98,weave));
    float folds = .75 + (crest-.5)*.71*(1.-smoothstep(.012,.052,aa));
    #else
    float folds = .75 + (abs(fract(room.x*12.)-.5)-.25)*(1.-smoothstep(.02,.07,aa));
    #endif
    float fabric = .5-abs(room.x-.5+.083*(draw-.5));
    curtain = 1.-smoothstep(.17-aa,.17+aa,fabric + .065*room.y - .13*draw);
    #if defined(TIRANA_STREET_GLASS) && defined(TIRANA_REFLECT_SKY)
    // Filter the inner hem separately so it does not turn into stripes
    // on the background LOD.
    float hem = smoothstep(.015,.083,fabric + .065*room.y - .13*draw);
    folds *= 1.-.28*nearby*hem;
    #endif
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
  // Tinted overlight and a narrow shadow cast by the crosspiece.
  tint *= 1. - .24*(1.-transom)*nearby;
  // A continuous shadow across the recessed jamb. Attenuate both
  // daylight and room light at the edges of the physical glass.
  float recess = min(lip.x,lip.y)-rim;
  float stop = min(crossbar-.018,recess);
  float contact = 1.-.46*nearby*(1.-smoothstep(.002,.047+aa,stop));
  tint = mix(framePaint*(.35+.23*smoothstep(.08,.92,inset.y)),tint,exposed);
  float shade = 0.;
  float shutterBottom = 1.;
  if (!slim && seed < 16.) {
    float drop = .09 + .043*seed;
    shutterBottom = 1.-drop;
    shade = smoothstep(shutterBottom-aa,shutterBottom+aa,uvPane.y);
    float ridge = (fract(uvPane.y*23.)-.5)*(1.-smoothstep(.009,.028,aa));
    float finish = 1.+.34*ridge;
    #if defined(TIRANA_STREET_GLASS) && defined(TIRANA_REFLECT_SKY) && !defined(FLAT_SHADED)
      if (shade > .001) finish = shutterFinish(reflectionRay,uvPane.y,shutterBottom,aa,finish);
    #endif
    tint = mix(tint,slats*finish,shade);
  }
  #ifdef TIRANA_STREET_GLASS
    #if defined(TIRANA_REFLECT_SKY) && !defined(FLAT_SHADED)
      if (openGlass * exposed * (1.-shade) > .001) {
        #ifdef TIRANA_ROOM_DEPTH
          // Only residential upper bays large enough to read. Curtains,
          // blinds and the existing sky reflection remain in front.
          if (!paneEconomy && !slim && style > 0. && style < 7. && aa < .035 && curtain < .999) {
            float amount = (1.-smoothstep(.012,.035,aa))*(1.-curtain)*(1.-shade)*exposed;
            float roomValue = tiranaInterior(inset,slope,draw,aa);
            tiranaRoomTransfer = mix(1.,roomValue,amount);
            tint = mix(tint,.35*tint+vec3(.23,.205,.175)*roomValue,amount);
          }
        #endif
        vec2 receiver = mix(inset,room,curtain);
        vec2 depth = vec2((slim ? .036 : .061) + .11*curtain);
        tint *= mix(1.,frameSunlight(reflectionRay,receiver,depth,rim,vec2(.5,.753),vec2(.018),aa,shutterBottom),1.-shade);
      }
    #endif
    tint = tiranaWindowReflection(reflectionRay,sight.z,tint,exposed*(1.-shade)*(1.-.30*curtain));
  #endif
  tint *= contact*(.53 + .47*smoothstep(.045,.175,min(edge.x,1.-uvPane.y)));
  framePaint *= .64+.36*smoothstep(.004,.038,gap);
  framePaint *= 1.+.31*(1.-smoothstep(.0,rim,uvPane.y));
  #if defined(TIRANA_STREET_GLASS) && defined(TIRANA_REFLECT_SKY) && !defined(FLAT_SHADED)
    // Recessed rubber seal at the boundary between sash and glass.
    // Resolve it analytically using the same pixel footprint as the frame.
    float trim = (1.-smoothstep(.011,.038,aa)) * float(!paneEconomy);
    if (trim > .001) {
      float joint = min(gap-rim,crossbar-.018);
      float seal = 1.-smoothstep(.001,.008+aa,abs(joint));
      float bevel = smoothstep(-.022-aa,-.012+aa,joint) * (1.-smoothstep(-.012,-.003+aa,joint));
      float upper = step(.5,uvPane.y);
      float highlight = mix(.29,-.27,upper)*bevel*(1.-tiranaGlassWeather.y);
      framePaint *= 1.+trim*(highlight-.78*seal);
      tint *= 1.-trim*.5*seal;
      #ifdef TIRANA_PANE_RAIN
      // Keep beads in individual pane coordinates. A narrow bright meniscus
      // trails each migrating drop, fading before it becomes subpixel.
      float wetGlass=paneRain*openGlass*exposed*(1.-shade)*(1.-smoothstep(.006,.018,aa));
      if(wetGlass>.015) {
        vec2 sheet=fract(uvPane*vec2(2.,1.));
        float column=sheet.x*13.;
        float key=fract((floor(column)+.37*seed+step(.5,uvPane.x)*.45)*.618034);
        float x=(fract(column)-.19-key*.62)/26.;
        float age=fract(paneTime*(.18+.36*key)+key*17.);
        float y=sheet.y-.968+.963*age;
        float trail=(1.-smoothstep(.0009,.0034+aa,abs(x)))*smoothstep(-.008,.005,y)
          *(1.-smoothstep(.012,.21,y));
        float bead=1.-smoothstep(.002,.006+aa,length(vec2(x,y*.61)));
        float glint=(.036*trail+.21*bead)*wetGlass*smoothstep(.0,.12,age)
          *(1.-smoothstep(.82,1.,age))*smoothstep(.27,.84,key);
        tint+=glint*(vec3(.08,.10,.13)+paneHorizon);
      }
      #endif
    }
  #endif
  return vec4(mix(framePaint,tint,openGlass),openGlass*exposed*(1.-shade)*(1.-.46*curtain)*contact);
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
  const modeledGlass = material.userData.tiranaStreetGlass === true;
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + (modeledGlass ? ':tirana-upper-glass-v11:' : ':tirana-upper-glass-v8:') + lightUpperOnly + ':' + modeledGlass + (modeledGlass ? streetSkyKey(streetGlassWeatherUniform(material)) : '');
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    if(modeledGlass){
      const weather=streetGlassWeatherUniform(material);
      shader.uniforms.tiranaGlassWeather=weather;
      bindStreetSky(shader,weather);
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float cityBay;\nvarying vec3 vTiranaPane;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vTiranaPane = vec3(uv,cityBay);
        #ifdef USE_INSTANCING
          vTiranaPane.z *= step(.5,abs(normal.z));
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n#define TIRANA_UPPER_PANES\nvarying vec3 vTiranaPane;\n' + (modeledGlass ? '#define TIRANA_STREET_GLASS\n' : '') +
        (lightUpperOnly ? '#define TIRANA_UPPER_ONLY_GLASS\n' : '') + upperPaneGLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 panePixel = max(fwidth(vTiranaPane.xy),vec2(.001));
        float paneDetail = (1.-smoothstep(.035,.15,max(panePixel.x,panePixel.y)))
                          *(1.-smoothstep(30.,130.,length(vViewPosition)));
        float paneMask = 1.;
        float plainGlaze = 0.;
        #if defined(TIRANA_STREET_GLASS) && !defined(TIRANA_UPPER_ONLY_GLASS)
          // Explicit mapped near window planes may have a zero style code
          // (no projected frame/curtain). The glass still reflects outdoors.
          if(vTiranaPane.z<.5 && paneDetail>0.) {
            plainGlaze=paneDetail;
            diffuseColor.rgb=tiranaWindowReflection(TIRANA_REFLECTED_RAY,TIRANA_SIGHT.z,diffuseColor.rgb,plainGlaze*.9);
            // Plain mapped window quads already have a complete 0..1 UV
            // frame. Use that perimeter only, never the sides of a box.
            #if defined(TIRANA_REFLECT_SKY) && !defined(FLAT_SHADED) && !defined(USE_INSTANCING)
              float sealPixel=max(panePixel.x,panePixel.y);
              if(!paneEconomy && sealPixel<.035){
                vec2 margin=min(vTiranaPane.xy,1.-vTiranaPane.xy);
                float edgeDist=min(margin.x,margin.y);
                float closeSeal=plainGlaze*(1.-smoothstep(.009,.035,sealPixel));
                float gasket=1.-smoothstep(.008-sealPixel,.018+sealPixel,edgeDist);
                float shade=1.-smoothstep(.016,.084+sealPixel,min(margin.x,1.-vTiranaPane.y));
                float lowerEdge=1.-smoothstep(.008,.062+sealPixel,vTiranaPane.y);
                float lip=1.-smoothstep(.0,.007+sealPixel,abs(edgeDist-.022));
                vec3 paneTint=diffuseColor.rgb*(1.-.52*gasket-.23*shade);
                paneTint+=diffuseColor.rgb*vec3(.17,.15,.12)*lowerEdge*(1.-gasket);
                paneTint+=vec3(.033,.039,.043)*lip*(.3+.7*lowerEdge)*(1.-.85*tiranaGlassWeather.y);
                diffuseColor.rgb=mix(diffuseColor.rgb,paneTint,closeSeal);
                paneMask-=closeSeal*.85*gasket;
                plainGlaze*=1.-closeSeal*(.78*gasket+.14*lowerEdge);
              }
            #endif
          }
        #endif
        if (vTiranaPane.z > .5 && paneDetail > 0.) {
          float code = floor(vTiranaPane.z+.5);
          vec4 pane = tiranaPane(vTiranaPane.xy,panePixel,floor(code/32.),mod(code,32.),diffuseColor.rgb,TIRANA_SIGHT TIRANA_STREET_ARGS);
          diffuseColor.rgb = mix(diffuseColor.rgb,pane.rgb,paneDetail);
          paneMask = mix(1.,pane.a,paneDetail);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.74,roughnessFactor,paneMask);' +
        (modeledGlass ? '\nroughnessFactor=mix(roughnessFactor,.22,.74*(vTiranaPane.z>.5 ? paneMask*paneDetail : plainGlaze));' : ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=paneMask;' +
        (modeledGlass && !lightUpperOnly ? `
// Existing generic residential panes are dielectric glass, not metal.
          float residentialStyle=floor(floor(vTiranaPane.z+.5)/32.);
          if(residentialStyle==4. || residentialStyle==6.) metalnessFactor=0.;` : ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=paneMask;' +
        (lightUpperOnly ? '\ntotalEmissiveRadiance*=step(.5,vTiranaPane.z);' : ''));
  };
  material.needsUpdate = true;
  return material;
}
