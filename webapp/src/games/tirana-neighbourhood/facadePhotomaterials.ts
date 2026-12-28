import {ringCurtainGLSL} from '../tirana-city-source/RingCurtainGlass';
import {careerShuttersGLSL,upperWallReliefGLSL,officeUpperReliefGLSL,ordinaryUpperWallHeightGLSL,ordinaryStreetHeightGLSL} from './upperWallRelief';
import {lowRiseReliefGLSL} from './lowRiseRelief';
import {bindStreetSky, streetSkyKey} from './streetSky';
import {streetGlassWeatherUniform,upperPaneGLSL} from './upperFacade';
import * as T from 'three';
import {civilianBuildingType} from './wallWindows.mjs';
import {startOptionalStartupPair} from './optionalStartupPair';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';

export const CITY_FACADE_RESPONSE = '/assets/tirana-streets/environment/civilian-facade-response-v1.webp';
export const CITY_FACADE_ATLAS = '/assets/tirana-streets/environment/civilian-wall-atlas-v1.webp';
export const ORDINARY_PLASTER_COLOR='/assets/tirana-streets/environment/ordinary-plaster-color-v1.webp';
export const ORDINARY_PLASTER_RESPONSE='/assets/tirana-streets/environment/ordinary-plaster-response-v1.webp';
export const ORDINARY_PLINTH_COLOR='/assets/tirana-streets/environment/ordinary-plaster-plinth-color-v2.webp';
export const ORDINARY_PLINTH_RESPONSE='/assets/tirana-streets/environment/ordinary-plaster-plinth-response-v2.webp';
export const ORDINARY_PANEL_COLOR='/assets/tirana-streets/environment/ordinary-facade-finish-color-v4.webp';
export const ORDINARY_PANEL_RESPONSE='/assets/tirana-streets/environment/ordinary-facade-finish-response-v4.webp';
export const ORDINARY_FIRED_COLOR='/assets/tirana-streets/environment/ordinary-facade-finish-color-v3.webp';
export const ORDINARY_FIRED_RESPONSE='/assets/tirana-streets/environment/ordinary-facade-finish-response-v3.webp';
// Stable art variation in the two spare facade byte bits. 128 is cleaner,
// 192 is more weathered; lower class and articulation bits are unchanged.
export function ordinaryPlasterWeatherBits(id:string|number){
 let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);
 return (h>>>0)%10<3?192:128;
}
// Location-constrained architectural treatment; shares the existing plaster atlas slot.
export const CITY_FACADE_HILLSIDE_PLASTER = 7;
export const CITY_FACADE_TODI_STUCCO = 8;

type Tags = Record<string, string | undefined>;
// Each class fits the spare low nibble of the existing facade byte.
// The opaque PBR response is a renderer preset, not measured reflectance.
export const SOURCE_TONE=9,SOURCE_GLASS=10,SOURCE_METAL=11,SOURCE_STONE=12,SOURCE_SHEET=13,SOURCE_REVIEWED_PAINT=14;
// Class 9 keeps the authored tone. Its previously unused 64 bit identifies
// an explicitly recorded, ordinary unreviewed brick wall only.
const SOURCE_PAINTED_BRICK = SOURCE_TONE + 64;
type SurfaceBuilding = {neighbourhood?:boolean;tags?:Tags;reviewedWall?:number;id?:string|number;name?:unknown;special?:unknown;part?:unknown;sourceBuildingId?:unknown;reviewedElevation?:unknown;reviewedCentralRelation?:unknown;siteUnderConstruction?:unknown;originalHeight?:unknown;visualLevels?:unknown};
function recordedOrdinaryMasonryEligible(b:SurfaceBuilding) {
 const t=b.tags??{};
 return b.id!=null&&!CIVIC_EXTERIORS.has(String(b.id))&&!b.name&&!b.special&&!b.part&&!b.sourceBuildingId&&
   b.reviewedWall==null&&b.reviewedElevation==null&&!b.reviewedCentralRelation&&!b.siteUnderConstruction&&b.originalHeight==null&&b.visualLevels==null&&
   homes.has(t.building??'')&&t['building:levels']!=='0'&&
   !['name','operator','official_name','emergency','police','security','access','construction','historic','amenity','military','building:part','facade:material','facade:colour','facade:color','building:color'].some(key=>t[key]);
}
// No new class: spare mode bit for explicitly recorded anonymous bare
// brick housing only. A named/reviewed/colored/institutional surface may
// never inherit this ordinary material just because its tag says brick.
export function ordinaryBareBrickScanEligible(b:SurfaceBuilding){
 const t=b.tags??{};
 return !!b.neighbourhood&&recordedOrdinaryMasonryEligible(b)&&
   t['building:material']==='brick'&&t.building!=='dormitory'&&
   t['building:colour']==null&&t['building:color']==null&&
   !['entrance','shop','office','tourism','leisure','healthcare','religion','worship','building:use'].some(k=>t[k]!=null);
}
// Explicit stone class 12 is otherwise an authored tone with no matched
// surface response. Keep every named, reviewed, painted or protected owner.
export function ordinaryBareStoneScanEligible(b:SurfaceBuilding){
 const t=b.tags??{};
 return !!b.neighbourhood&&recordedOrdinaryMasonryEligible(b)&&
   t['building:material']==='stone'&&t.building!=='dormitory'&&
   t['building:colour']==null&&t['building:color']==null&&
   !['entrance','shop','office','tourism','leisure','healthcare','religion','worship','building:use'].some(k=>t[k]!=null);
}
// The existing coarse concrete photograph stays; only anonymous, uncolored
// recorded concrete homes can use the joint-free CC0 cement scan at close range.
export function ordinaryBareConcreteScanEligible(b:SurfaceBuilding){
 const t=b.tags??{};
 return !!b.neighbourhood&&recordedOrdinaryMasonryEligible(b)&&
   t['building:material']==='concrete'&&t.building!=='dormitory'&&
   t['building:colour']==null&&t['building:color']==null&&
   !['entrance','shop','office','tourism','leisure','healthcare','religion','worship','building:use'].some(k=>t[k]!=null);
}
export function sourceSurfaceClass(b:SurfaceBuilding,roof=false){
 if(!b.neighbourhood||!b.tags)return 0;
 const material=b.tags[roof?'roof:material':'building:material'];
 switch(material){
  case 'glass':return SOURCE_GLASS;
  case 'metal':case 'steel':return SOURCE_METAL;
  case 'stone':return SOURCE_STONE;
  case 'plastic_sheeting':return SOURCE_SHEET;
 }
 // A verified paint tone need not turn its exterior into untextured plastic.
 if(!roof&&b.reviewedWall!=null)return SOURCE_REVIEWED_PAINT;
 const colour=b.tags[roof?'roof:colour':'building:colour']?.trim().toLowerCase();
 const validTone=colour&&(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(colour)||Object.hasOwn(T.Color.NAMES,colour));
 if (!validTone) return 0;
 if (!roof && recordedOrdinaryMasonryEligible(b)) {
   if (material==='brick') return SOURCE_PAINTED_BRICK;
   // All tagged walls retain class 9 and the original tint. Modes 2/3
   // select the existing clean/weathered plaster scan, with no new maps.
   if (material==='plaster'||material==='stucco') return SOURCE_TONE+ordinaryPlasterWeatherBits(b.id!);
 }
 return SOURCE_TONE;
}

const homes = new Set(['apartments', 'residential', 'house', 'detached', 'terrace', 'semidetached_house', 'villa', 'dormitory']);
const shops = new Set(['retail', 'commercial', 'office', 'hotel']);
const nonFinished = new Set(['construction', 'ruins', 'roof', 'shed', 'garage', 'greenhouse']);
/** IDs are rendering classes, not survey claims. 1–3 are specified materials;
 * 4–6 are representative residential, retail or generic civilian finishes. */
export function cityFacadeClass(tags: Tags = {}): number {
  const type = civilianBuildingType(tags);
  if (nonFinished.has(type) || tags.construction || tags.historic || tags.amenity || tags.military) return 0;
  switch (tags['building:material']) {
    case 'brick': return 1;
    case 'plaster': case 'stucco': return 2;
    case 'concrete': return 3;
    case undefined: case '': break;
    default: return 0;
  }
  return homes.has(type) ? 4 : shops.has(type) ? 5 : type === 'yes' ? 6 : 0;
}

// Authored proxy for the pale, aged stucco visible on this block. A local
// exterior style, not a measurement or an OSM building:material assertion.
const TODI_STUCCO_WAYS=new Set(['548010392','548611500']);
export function cityBuildingFacadeClass(building:{id?:string|number;tags?:Tags}):number{
 const tags=building.tags??{};
 if(tags['building:levels']==='0')return 0;
 const base=cityFacadeClass(tags);
 return base===6&&TODI_STUCCO_WAYS.has(String(building.id))&&
   tags['addr:street']==='Rruga Todi Shkurti'&&tags['building:levels']==='2'
   ? CITY_FACADE_TODI_STUCCO : base;
}

/** The window fallback is immediate and independent of texture availability.
 * When loaded, the existing licensed atlas adds surface detail to the same draw. */
const defaultTextureLoader = (url:string) => new T.TextureLoader().loadAsync(url);
export function installFacadePhotomaterials(material: T.MeshStandardMaterial,
  load?: (url: string) => Promise<T.Texture>, loadTextures = true,
  loadResponse: ((url: string) => Promise<T.Texture>) | undefined = load ? undefined : defaultTextureLoader,
  reviewedPaintResponse = false, ordinaryCoatingMacro = false, careerDetail=false) {
  const shutters=careerDetail&&reviewedPaintResponse;
  const modeledGlass=material.userData.tiranaStreetGlass===true;
  let coatingSupported = reviewedPaintResponse && modeledGlass && ordinaryCoatingMacro;
  const coatingEnabled={value:coatingSupported?1:0};
  const loadPhotograph=load ?? defaultTextureLoader;
  let dead = false;
  const atlas = {value: null as T.Texture | null};
  const atlasReady = {value: 0};
  const responseAtlas = {value: null as T.Texture | null};
  const responseReady = {value: 0};
  const plasterColor={value:null as T.Texture|null};
  const plasterResponse={value:null as T.Texture|null};
  const plasterReady={value:0};
  const plasterAtlasHeight={value:512};
  const plinthReady={value:0};
  const firedReady={value:0};
  const panelScanReady={value:0};
  const oldCompile = material.onBeforeCompile;
  const oldKey = material.customProgramCacheKey;
  material.customProgramCacheKey = () => oldKey.call(material) + (shutters?':career-shutters-v1':'') + (modeledGlass?':civilian-facade-response-bays-v26:':':civilian-facade-response-bays-v25:') + Number(reviewedPaintResponse) + ':' + modeledGlass + (reviewedPaintResponse?':ordinary-upper-trim-v1:street-trim-v1':'') + (coatingSupported?':licensed-coating-macro-v1':'')+':ordinary-plinth-scan-v1:ordinary-fired-scan-v1:ordinary-panel-scan-v1:ordinary-brick-face-v1:ordinary-office-concrete-v1:ordinary-stone-microdetail-v1:ordinary-concrete-microdetail-v1' + (modeledGlass ? streetSkyKey(streetGlassWeatherUniform(material)) : '');
  material.onBeforeCompile = (shader, renderer) => {
    const ordinaryCoatingMacro=coatingSupported;
    const upperReliefSource=ordinaryCoatingMacro?upperWallReliefGLSL
    .replace('vec2 aa,float seed) {','vec2 aa,float seed, out float coatingAccentMask) {')
    .replace(/  return wall;(?=\s*}\s*$)/, `  // Only the underlying plaster field may receive the scan layer.
  coatingAccentMask=max(max(panel,moulding),max(max(jamb,sill),max(max(course,underside),max(cap,ledge))));
  return wall;`):upperWallReliefGLSL;

    if(ordinaryCoatingMacro)shader.uniforms.cityOrdinaryCoatingEnabled=coatingEnabled;
    oldCompile.call(material, shader, renderer);
    if(modeledGlass){
      const weather=streetGlassWeatherUniform(material);
      shader.uniforms.tiranaGlassWeather=weather;
      bindStreetSky(shader,weather);
    }
    shader.uniforms.cityFacadeAtlas = atlas;
    shader.uniforms.cityFacadeAtlasReady = atlasReady;
    shader.uniforms.cityFacadeResponse = responseAtlas;
    shader.uniforms.cityFacadeResponseReady = responseReady;
    shader.uniforms.cityOrdinaryPlasterColor=plasterColor;
    shader.uniforms.cityOrdinaryPlasterResponse=plasterResponse;
    shader.uniforms.cityOrdinaryPlasterReady=plasterReady;
    shader.uniforms.cityOrdinaryPlasterAtlasHeight=plasterAtlasHeight;
    shader.uniforms.cityOrdinaryPlinthReady=plinthReady;
    shader.uniforms.cityOrdinaryFiredReady=firedReady;
    shader.uniforms.cityOrdinaryPanelReady=panelScanReady;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float cityFacadeClass;\nattribute vec4 cityWindow;\nvarying vec4 vCityFacade;\nvarying vec4 vCityWindow;\nvarying vec2 vCityWindowSize;\nvarying float vCityWallWeather;\nvarying float vCityPlasterMode;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCityFacade = vec4(uv, mod(cityFacadeClass,16.), step(2.5,cityWindow.y * 128.)+2.*mod(floor(cityFacadeClass/16.),4.));\nvCityWallWeather = mod(cityFacadeClass,16.)==9. || mod(cityFacadeClass,16.)==1. ? 0. : step(63.5,cityFacadeClass)*(mod(cityFacadeClass,16.)==5. ? 0. : 1.)*(mod(cityFacadeClass,16.)==12. || mod(cityFacadeClass,16.)==3. ? 0. : 1.);\nvCityPlasterMode = floor(cityFacadeClass/64.);\nfloat cityMeta = floor(cityWindow.z*65535.+.5);\nvCityWindow = vec4(cityWindow.xy * vec2(24.,128.) - vec2(0.,2.),floor(cityMeta/512.),mod(cityMeta,512.));\nfloat baySize = floor(cityWindow.w * 65535. + .5);\nvCityWindowSize = vec2(floor(baySize / 256.), mod(baySize, 256.)) / 510.;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D cityFacadeAtlas;\nuniform float cityFacadeAtlasReady;\nuniform sampler2D cityFacadeResponse;\nuniform float cityFacadeResponseReady;\nuniform sampler2D cityOrdinaryPlasterColor;\nuniform sampler2D cityOrdinaryPlasterResponse;\nuniform float cityOrdinaryPlasterReady;\nuniform float cityOrdinaryPlasterAtlasHeight;\nuniform float cityOrdinaryPlinthReady;\nuniform float cityOrdinaryFiredReady;\nuniform float cityOrdinaryPanelReady;\nvarying vec4 vCityFacade;\nvarying vec4 vCityWindow;\nvarying vec2 vCityWindowSize;\nvarying float vCityWallWeather;\nvarying float vCityPlasterMode;\n' + (modeledGlass ? '#define TIRANA_STREET_GLASS\n' : '') + (ordinaryCoatingMacro?'uniform float cityOrdinaryCoatingEnabled;\n':'') + upperPaneGLSL + lowRiseReliefGLSL + upperReliefSource + (shutters?careerShuttersGLSL:'') + officeUpperReliefGLSL + (reviewedPaintResponse?ordinaryUpperWallHeightGLSL+ordinaryStreetHeightGLSL:""))
      .replace('#include <map_fragment>', `
        // Keep the standard texture sample and its derivatives coherent.
        // Only recorded surfaces bypass the shared warm plaster and grain.
        float sourceFinish = vCityFacade.z>14.5 && vCityFacade.y<=1.03 ? 6. : vCityFacade.z;
        bool taggedExterior = sourceFinish > 8.5;
        bool paintedBrick = sourceFinish==9. && vCityPlasterMode==1.;
        bool paintedPlaster = sourceFinish==9. && vCityPlasterMode>1.5;
        bool useOrdinaryPlaster = (abs(sourceFinish-6.)<.5 || abs(sourceFinish-4.)<.5 || paintedPlaster) && vCityPlasterMode>1.5 && cityOrdinaryPlasterReady>.5;
        float plasterSlot=step(2.5,vCityPlasterMode);
        float plasterFrequency=mix(1.9,1.,plasterSlot);
        bool reviewedPaint = ${reviewedPaintResponse ? "abs(sourceFinish-14.)<.5" : "false"};
        vec3 beforePlaster = diffuseColor.rgb;
        #include <map_fragment>
        if (taggedExterior) diffuseColor.rgb = beforePlaster;
        // Physical microdetail is independent of the photographic tint atlas.
        // Exclude protected/unclassified surfaces and brick (different source).
        float responseWeight = ((!taggedExterior && sourceFinish > 1.5) || reviewedPaint || (paintedPlaster && useOrdinaryPlaster))
          ? (useOrdinaryPlaster ? 1. : cityFacadeResponseReady) * (1.0 - smoothstep(30.0, 130.0, length(vViewPosition)))
          : 0.0;
        float concreteResponse = (vCityFacade.z > 2.5 && vCityFacade.z < 3.5) ||
          (vCityFacade.z > 4.5 && vCityFacade.z < 5.5) ? 1.0 : 0.0;
        vec2 wallDx = dFdx(vCityFacade.xy), wallDy = dFdy(vCityFacade.xy);
        float detailRepeat = useOrdinaryPlaster ? plasterFrequency : mix(2.08, 1.55, concreteResponse);
        vec2 detailUv = vCityFacade.xy * detailRepeat;
        vec2 uvDx = wallDx * detailRepeat, uvDy = wallDy * detailRepeat;
        vec3 responseTexel = vec3(.5,.5,.86);
        vec2 detailMirror = mod(detailUv, 2.0);
        vec2 detailFlip = useOrdinaryPlaster && !paintedPlaster ? vec2(1.) : vec2(1.0) - 2.0 * step(vec2(1.0), detailMirror);
        vec2 scaleAtlas = (useOrdinaryPlaster ? 447. / vec2(1024.,cityOrdinaryPlasterAtlasHeight) : 239.0 / vec2(512.0,256.0)) * detailFlip;
        vec2 atlasDx = uvDx*scaleAtlas, atlasDy = uvDy*scaleAtlas;
        // Fade the normal response before a footprint reaches the neighbouring
        // atlas slot. Do not let a mirrored seam collapse the UV derivative.
        float responseResolution = useOrdinaryPlaster ? 448. : 239.;
        float responseSpan = max(dot(uvDx,uvDx),dot(uvDy,uvDy)) * responseResolution * responseResolution;
        responseWeight *= 1.-smoothstep(25.,196.,responseSpan);
        if (responseWeight > 0.0) {
          vec2 mirroredTile = 1.0 - abs(detailMirror - 1.0);
          vec2 uvAtlas = vec2(.5 * concreteResponse, 0.0) +
            (vec2(8.5) + mirroredTile * 239.0) / vec2(512.0,256.0);
          if(useOrdinaryPlaster){
            vec2 plasterUv=vec2(.5*plasterSlot,0.)+(vec2(32.5)+(paintedPlaster?mirroredTile:fract(detailUv))*447.)/vec2(1024.,cityOrdinaryPlasterAtlasHeight);
            responseTexel=textureGrad(cityOrdinaryPlasterResponse,plasterUv,atlasDx,atlasDy).rgb;
          }else responseTexel = textureGrad(cityFacadeResponse, uvAtlas, atlasDx, atlasDy).rgb;
        }
        // The 512-pixel colour atlas has 24 texels of gutter per side.
        // For sub-pixel masonry, retain the wall tint and avoid an atlas fetch.
        // Select the old photographic response inside projected panes. The new
        // material is sampled only on the solid shell, including its surround.
        // Compute derivatives outside the conditional to keep mip choice stable.
        vec2 plasterBayDx=dFdx(vCityWindow.xy),plasterBayDy=dFdy(vCityWindow.xy);
        vec2 plasterAA=max(abs(plasterBayDx)+abs(plasterBayDy),vec2(.003));
        float plasterFinish=floor(vCityWindow.w+.5);
        bool plasterDoor=plasterFinish>.5&&plasterFinish<12.5&&vCityWindow.y<1.&&floor(vCityWindow.x)+1.==plasterFinish;
        float plasterPane=0.;
        if(vCityWindow.z>.5&&vCityWindow.y>0.&&vCityWindow.y<vCityWindow.z&&!plasterDoor){
          vec2 d=abs(fract(vCityWindow.xy)-.5);
          vec2 edgeAA=min(plasterAA,max(vCityWindowSize*.5,vec2(.0001)));
          vec2 aperture=1.-smoothstep(vCityWindowSize-edgeAA,vCityWindowSize+edgeAA,d);
          plasterPane=aperture.x*aperture.y*(1.-smoothstep(.08,.32,max(plasterAA.x,plasterAA.y)));
        }
        bool useOrdinaryPlasterColor=useOrdinaryPlaster&&plasterPane<.5;
        // Retain old brick photo's masonry grid. Its darker/less chromatic
        // joints explicitly gate new scan microstructure to face interiors.
        float brickMicroWeight=0.;
        vec2 brickMicroUv=vCityFacade.xy*vec2(4./.17,4./.037);
        vec2 brickMicroDx=wallDx*vec2(4./.17,4./.037),brickMicroDy=wallDy*vec2(4./.17,4./.037);
        vec2 brickMicroFlip=vec2(1.);
        vec3 brickMicroResponse=vec3(.5,.5,.85);
        float stoneMicroWeight=0.;
        vec2 stoneMicroUv=vCityFacade.xy*(4./.52734375);
        vec2 stoneMicroDx=wallDx*(4./.52734375),stoneMicroDy=wallDy*(4./.52734375);
        vec2 stoneMicroFlip=vec2(1.);
        vec3 stoneMicroResponse=vec3(.5,.5,.82);
        float cementMicroWeight=0.;
        // Restrict to the pore field between the scan's two form-tie marks.
        // Preserve metric scale: 192/224 of the original .464 m height.
        vec2 cementMicroRepeat=vec2(4./.647,4./(.464*192./224.));
        vec2 cementMicroUv=vCityFacade.xy*cementMicroRepeat;
        vec2 cementMicroDx=wallDx*cementMicroRepeat,cementMicroDy=wallDy*cementMicroRepeat;
        vec2 cementMicroFlip=vec2(1.);
        vec3 cementMicroResponse=vec3(.5,.5,.85);
        float wallResolution = useOrdinaryPlasterColor ? 448. * plasterFrequency : 208.;
        float wallSpan = max(dot(wallDx,wallDx),dot(wallDy,wallDy)) * wallResolution * wallResolution;
        float wallDetail = 1.-smoothstep(64.,324.,wallSpan);
        if ((!taggedExterior || reviewedPaint || paintedBrick || (paintedPlaster && useOrdinaryPlasterColor)) && sourceFinish > 0.5 && (useOrdinaryPlasterColor || cityFacadeAtlasReady > 0.5) && wallDetail > 0.) {
          float c = paintedBrick ? 1. : vCityFacade.z;
          vec2 slot = c < 1.5 ? vec2(0.,1.) : c < 2.5 || c > 5.5 ? vec2(1.,1.) :
            c < 3.5 || c > 4.5 ? vec2(0.,0.) : vec2(1.,0.);
          vec2 repeat = useOrdinaryPlasterColor ? vec2(plasterFrequency) : c < 1.5 ? vec2(2.3, 2.5) : c < 2.5 ? vec2(2.2,1.8) : vec2(1.9);
          vec2 cycle = mod(vCityFacade.xy * repeat, 2.0);
          vec2 tile = 1.0 - abs(cycle-1.0);
          vec2 mirror = 1.-2.*step(vec2(1.),cycle);
          vec2 gradient = mirror * repeat * (208./512.);
          vec2 atlasUv = .5 * slot + (24.0 + tile * 208.0) / 512.0;
          vec3 photo;
          if(useOrdinaryPlasterColor){
            vec2 plasterUv=vec2(.5*plasterSlot,0.)+(vec2(32.5)+(paintedPlaster?tile:fract(vCityFacade.xy*repeat))*447.)/vec2(1024.,cityOrdinaryPlasterAtlasHeight);
            vec2 plasterGradient=(paintedPlaster?mirror:vec2(1.))*repeat * 447./vec2(1024.,cityOrdinaryPlasterAtlasHeight);
            photo=textureGrad(cityOrdinaryPlasterColor,plasterUv,wallDx*plasterGradient,wallDy*plasterGradient).rgb;
          }else photo = textureGrad(cityFacadeAtlas,atlasUv,wallDx*gradient,wallDy*gradient).rgb;
          float strength = c > 7.5 ? .54 : c > 6.5 ? .43 : c > 5.5 ? .22 : c > 3.5 ? .30 : .56;
          if (paintedBrick) {
            // Neutral luminance from the existing licensed brick tile. Keep
            // the authored RGB chromaticity, with no invented normal map.
            float grain = dot(photo,vec3(.2126,.7152,.0722));
            diffuseColor.rgb *= mix(1.,clamp(grain/.24804,.5,1.5),.56*wallDetail);
          } else if (paintedPlaster) {
            // Luminance only, from the matched licensed scan. No fabricated
            // normal or hue shift; the packed paired response supplies microrelief.
            float grain = dot(photo,vec3(.2126,.7152,.0722));
            diffuseColor.rgb *= mix(1.,clamp(grain/mix(.47976,.48132,plasterSlot),.55,1.45),.88*wallDetail);
          } else if (reviewedPaint) {
            // Neutral grain preserves the documented paint hue. Broad patch
            // variation reads as aged coating, not painted-on brick or cracks.
            float grain = dot(photo,vec3(.2126,.7152,.0722));
            float coatingVariation = sin(vCityFacade.x*1.73+sin(vCityFacade.y*2.47)) *
                          sin(vCityFacade.y*1.49-vCityFacade.x*.38);
            diffuseColor.rgb *= 1. + wallDetail * (.27 * (grain-.36) + .055 * coatingVariation);
          } else {
            if(useOrdinaryPlasterColor) diffuseColor.rgb *= mix(vec3(1.),clamp(photo/.48,vec3(.55),vec3(1.45)),mix(.72,.64,plasterSlot)*wallDetail);
            else diffuseColor.rgb *= mix(vec3(1.), min(photo * 2.15, vec3(1.30)), (strength+vCityWallWeather*.085)*wallDetail);
          }
          if(abs(sourceFinish-1.)<.5 && abs(vCityPlasterMode-1.)<.5 && cityOrdinaryFiredReady>.5 &&
             !taggedExterior && !paintedBrick && !plasterDoor && totalEmissiveRadiance.r<=0.){
            float photoLuma=dot(photo,vec3(.2126,.7152,.0722));
            // Conservative mask measured against the exact existing photo.
            // Keep all dark grout and frame/window margins, not just a
            // procedural approximation of the wall's actual brick layout.
            float face=smoothstep(.19,.29,photo.r-photo.g)*smoothstep(.13,.24,photoLuma);
            vec2 border=abs(fract(vCityWindow.xy)-.5)-vCityWindowSize;
            float frameClear=vCityWindow.z>.5?smoothstep(.065,.105,max(border.x,border.y)):1.;
            float footprint=max(length(brickMicroDx*vec2(224.,96.)),length(brickMicroDy*vec2(224.,96.)));
            brickMicroWeight=face*wallDetail*frameClear*(1.-smoothstep(.001,.06,plasterPane))*
              (1.-smoothstep(5.,14.,footprint))*(1.-smoothstep(12.,30.,length(vViewPosition)));
            if(brickMicroWeight>.001){
              vec2 cycle=mod(brickMicroUv,2.);
              brickMicroFlip=1.-2.*step(vec2(1.),cycle);
              vec2 interior=1.-abs(cycle-1.);
              float slot=0.; // globally mirror one real face crop without discontinuities
              vec2 atlasSize=vec2(1024.,cityOrdinaryPlasterAtlasHeight);
              vec2 scale=vec2(223.,95.)/atlasSize;
              vec2 grainUv=(vec2(272.5,528.5+128.*slot)+interior*vec2(223.,95.))/atlasSize;
              vec2 dx=brickMicroDx*brickMicroFlip*scale,dy=brickMicroDy*brickMicroFlip*scale;
              vec3 scanned=textureGrad(cityOrdinaryPlasterColor,grainUv,dx,dy).rgb;
              float grain=dot(scanned,vec3(.2126,.7152,.0722));
              // Actual scan diffuse/normal/roughness microstructure, not
              // claim that the underlying different photo was the scan.
              float contrast=clamp(1.+(grain/mix(.167708,.148767,slot)-1.)*1.45,.60,1.48);
              diffuseColor.rgb*=mix(1.,contrast,.85*brickMicroWeight);
              brickMicroResponse=textureGrad(cityOrdinaryPlasterResponse,grainUv,dx,dy).rgb;
            }
          }
        }
        if(abs(sourceFinish-12.)<.5 && abs(vCityPlasterMode-1.)<.5 &&
           cityOrdinaryPlinthReady>.5 && taggedExterior && !plasterDoor && totalEmissiveRadiance.r<=0.){
          // Reuse the verified joint-free mineral scan already in the v2
          // atlas. No invented stone blocks/mortar or changed source color.
          vec2 stoneBorder=abs(fract(vCityWindow.xy)-.5)-vCityWindowSize;
          float frameClear=vCityWindow.z>.5?smoothstep(.065,.105,max(stoneBorder.x,stoneBorder.y)):1.;
          float footprint=224.*max(length(stoneMicroDx),length(stoneMicroDy));
          stoneMicroWeight=frameClear*(1.-smoothstep(.001,.06,plasterPane))*
            (1.-smoothstep(6.,16.,footprint))*(1.-smoothstep(18.,50.,length(vViewPosition)));
          if(stoneMicroWeight>.001){
            vec2 cycle=mod(stoneMicroUv,2.);
            stoneMicroFlip=1.-2.*step(vec2(1.),cycle);
            vec2 interior=1.-abs(cycle-1.);
            vec2 atlasSize=vec2(1024.,cityOrdinaryPlasterAtlasHeight);
            vec2 scale=vec2(223.)/atlasSize;
            vec2 scanUv=(vec2(16.5,528.5)+interior*223.)/atlasSize;
            vec2 dx=stoneMicroDx*stoneMicroFlip*scale,dy=stoneMicroDy*stoneMicroFlip*scale;
            vec3 scanned=textureGrad(cityOrdinaryPlasterColor,scanUv,dx,dy).rgb;
            float grain=dot(scanned,vec3(.2126,.7152,.0722));
            diffuseColor.rgb*=mix(1.,clamp(grain/.111313,.48,1.60),.80*stoneMicroWeight);
            stoneMicroResponse=textureGrad(cityOrdinaryPlasterResponse,scanUv,dx,dy).rgb;
          }
        }
        if(abs(sourceFinish-3.)<.5 && abs(vCityPlasterMode-1.)<.5 &&
           cityOrdinaryPanelReady>.5 && cityFacadeAtlasReady>.5 && cityFacadeResponseReady>.5 &&
           !taggedExterior && !plasterDoor && totalEmissiveRadiance.r<=0.){
          // Same verified CC0 joint-free concrete crop used by sage panels and
          // anonymous office spandrels. Preserve the underlying authored
          // concrete photograph, rather than introducing a second panel grid.
          vec2 border=abs(fract(vCityWindow.xy)-.5)-vCityWindowSize;
          float clearance=vCityWindow.z>.5?smoothstep(.065,.105,max(border.x,border.y)):1.;
          float footprint=max(length(cementMicroDx*vec2(224.,192.)),length(cementMicroDy*vec2(224.,192.)));
          cementMicroWeight=wallDetail*clearance*(1.-smoothstep(.001,.06,plasterPane))*
            (1.-smoothstep(5.,14.,footprint))*(1.-smoothstep(14.,44.,length(vViewPosition)));
          if(cementMicroWeight>.001){
            vec2 cycle=mod(cementMicroUv,2.);
            cementMicroFlip=1.-2.*step(vec2(1.),cycle);
            vec2 interior=1.-abs(cycle-1.);
            vec2 atlasSize=vec2(1024.,cityOrdinaryPlasterAtlasHeight),scale=vec2(223.,191.)/atlasSize;
            vec2 scanUv=(vec2(784.5,544.5)+interior*vec2(223.,191.))/atlasSize;
            vec2 dx=cementMicroDx*cementMicroFlip*scale,dy=cementMicroDy*cementMicroFlip*scale;
            vec3 scanned=textureGrad(cityOrdinaryPlasterColor,scanUv,dx,dy).rgb;
            float grain=dot(scanned,vec3(.2126,.7152,.0722));
            float contrast=clamp(1.+(grain/.322051-1.)*1.45,.65,1.42);
            diffuseColor.rgb*=mix(1.,contrast,.85*cementMicroWeight);
            cementMicroResponse=textureGrad(cityOrdinaryPlasterResponse,scanUv,dx,dy).rgb;
            responseWeight*=1.-cementMicroWeight;
          } else cementMicroWeight=0.;
        }
        // Low plaster skirt: ground-floor depth cue follows the existing
        // wall projection only. Roof, silhouette, road and windows stay put.
        if(vCityFacade.z > 6.5 && vCityFacade.z < 7.5)
          diffuseColor.rgb *= mix(vec3(.82,.79,.74),vec3(1.),smoothstep(.07,.21,vCityFacade.y));
        // Only coded glass can emit light, including while the close mesh
        // is queued or evicted. This batch also contains walls and roofs.
        vec3 projectedLight = vec3(0.);
        float projectedGlaze = 0.;
        float wallCoverage = 0.;
        // Existing ordinary anonymous class gate only. A 0.527 m
        // joint-free crop from the licensed scan supplies the stone grain.
        float plinthWeight=0.;
        vec2 plinthUv=vCityFacade.xy*(2./.52734375);
        vec2 plinthDx=wallDx*(2./.52734375),plinthDy=wallDy*(2./.52734375);
        vec2 plinthFlip=vec2(1.);
        float plinthSpan=max(dot(plinthDx,plinthDx),dot(plinthDy,plinthDy))*224.*224.;
        float plinthDetail=1.-smoothstep(25.,196.,plinthSpan);
        vec3 plinthResponse=vec3(.5,.5,.85);
        bool ordinaryPlinth=cityOrdinaryPlinthReady>.5 && useOrdinaryPlaster && !paintedPlaster &&
          (abs(sourceFinish-4.)<.5||abs(sourceFinish-6.)<.5);
        bool ordinaryFired=cityOrdinaryFiredReady>.5 && useOrdinaryPlaster && !paintedPlaster &&
          (abs(sourceFinish-4.)<.5||abs(sourceFinish-6.)<.5);
        float firedWeight=0.,firedSlot=0.;
        vec2 firedUv=vec2(0.),firedFlip=vec2(1.),firedDx=vec2(0.),firedDy=vec2(0.);
        vec3 firedResponse=vec3(.5,.5,.85);
        float panelWeight=0.,panelSlot=0.;
        vec2 panelUv=vec2(0.),panelFlip=vec2(1.),panelDx=vec2(0.),panelDy=vec2(0.);
        vec3 panelResponse=vec3(.5,.5,.85);
        ${reviewedPaintResponse?'float ordinaryWallReliefHeight=0.; float ordinaryWallReliefMask=0.;':''}
        ${ordinaryCoatingMacro?'float coatingAccentMask=0.;':''}
        bool roomsOn = totalEmissiveRadiance.r > 0.;
        // Window lines soften before they become smaller than a pixel.
        vec2 bayDx = dFdx(vCityWindow.xy), bayDy = dFdy(vCityWindow.xy);
        vec2 aa = max(abs(bayDx)+abs(bayDy), vec2(.003));
        // The outline can run either way. Wall U always follows (-nz,nx),
        // opposite the close pane's right vector. Compare the gradients
        // before branching, keeping row and column IDs in source order.
        bool reversePane = wallDx.x*bayDx.x + wallDy.x*bayDy.x > 0.;
        float projectedPane = 0.;
        bool ordinaryUpperTrim = false;
        bool streetTrim = false;
        float packedFinish = floor(vCityWindow.w+.5);
        ${shutters?`// Only marked apartment/neutral rows. Single-tier low rise
        // uses 448..463, retaining the original ninth bit and treatment.
        bool shutterBay=(packedFinish>=384.&&packedFinish<416.)||packedFinish>=480.;
        if(shutterBay)packedFinish-=256.;`:''}
        bool entryFace = packedFinish > .5 && packedFinish < 12.5;
        bool doorway = entryFace && vCityWindow.y < 1. && floor(vCityWindow.x)+1. == packedFinish;
        if (vCityWindow.z > .5 && vCityWindow.y > 0. && vCityWindow.y < vCityWindow.z && !doorway) {
          vec2 cell = fract(vCityWindow.xy);
          vec2 d = abs(cell - .5);
          vec2 edgeAA = min(aa, max(vCityWindowSize * .5, vec2(.0001)));
          vec2 aperture = 1. - smoothstep(vCityWindowSize-edgeAA,vCityWindowSize+edgeAA,d);
          float detail = 1. - smoothstep(.08,.32,max(aa.x,aa.y));
          float coverage = aperture.x * aperture.y * detail;
          wallCoverage = coverage;
          responseWeight *= 1.0-coverage;
          // Original, metric facade art. At distance the bay collapses into
          // a single aperture; sill, jambs and reflections fade before they shimmer.
          float closeDetail = (1. - smoothstep(.027,.115,max(aa.x,aa.y))) * (1.0 - smoothstep(30.0,130.0,length(vViewPosition)));
          vec2 frameWidth = min(vCityWindowSize * vec2(.16,.12), vec2(.024,.023));
          vec2 revealSize = vCityWindowSize + frameWidth;
          vec2 surround = 1. - smoothstep(revealSize-edgeAA,revealSize+edgeAA,d);
          float reveal = max(0.,surround.x*surround.y*detail-coverage);
          diffuseColor.rgb *= 1. - reveal*mix(.24,.37,closeDetail);
          vec2 insideSize = vCityWindowSize - frameWidth;
          vec2 insideGlass = 1. - smoothstep(insideSize-edgeAA,insideSize+edgeAA,d);
          float frame = max(0.,coverage - insideGlass.x*insideGlass.y*detail)*closeDetail;
          float relativeY = clamp((cell.y-.5)/max(.001,vCityWindowSize.y)*.5+.5,0.,1.);
          // Retain the daylight gradient independently of the room lighting.
          vec3 reflection = mix(vec3(.011,.018,.022),vec3(.047,.068,.083),smoothstep(.30,.94,relativeY));
          vec3 legacyGlass = diffuseColor.rgb*vec3(.30,.41,.48)*(.84+.16*smoothstep(.44,.67,cell.y)) + vec3(.022,.038,.050);
          vec3 nearGlass = diffuseColor.rgb*vec3(.21,.29,.34)+reflection;
          vec3 shellGlass = nearGlass;
          #ifdef TIRANA_STREET_GLASS
            // The fallback shares the real panes’ direction. Coded rooms
            // below still keep their own recess, frames, curtain and slats.
            shellGlass = tiranaWindowReflection(TIRANA_REFLECTED_RAY,TIRANA_SIGHT.z,nearGlass,.82);
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb,mix(legacyGlass,shellGlass,closeDetail),coverage*(.82+.06*closeDetail));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19,.18,.16),frame*.57);
          float sillY = .5-vCityWindowSize.y;
          float sill = 1.-smoothstep(edgeAA.y,edgeAA.y+.018,abs(cell.y-sillY+.021));
          diffuseColor.rgb *= 1. + .11*closeDetail*sill*surround.x;
          // The ninth bit only occurs on the original single-tier shell.
          float finish = entryFace ? 0. : mod(packedFinish,256.);
          bool streetBase=vCityFacade.w>=2. && vCityFacade.w<3.5 && vCityWindow.y<=1.;
          if(packedFinish>=256. && closeDetail>0. && coverage<1.) {
            vec3 masonry = lowRiseRelief(diffuseColor.rgb,vCityWindow.xy,vCityFacade.w,vCityWindowSize,aa,mod(finish,16.));
            diffuseColor.rgb = mix(diffuseColor.rgb,masonry,closeDetail*(1.-coverage));
            if(ordinaryPlinth && !roomsOn && !entryFace){
              // Match the exact original two-course skirt and retain all
              // mortar, drip cap, jambs and window aperture edges.
              float y=vCityFacade.w, cap=.135+.016*mod(finish,4.);
              float tile=vCityWindow.x*5.+.5*step(.5,y/cap);
              float grout=max(trimStrip(fract(tile+.5)-.5,.016,aa.x*5.),trimStrip(y-cap*.5,.003,aa.y*1.7));
              float frameClear=smoothstep(.065,.10,max(d.x-vCityWindowSize.x,d.y-vCityWindowSize.y));
              plinthWeight=closeDetail*plinthDetail*(1.-smoothstep(.001,.06,coverage))*
                (1.-smoothstep(cap-.026,cap-.010,y))*(1.-grout)*frameClear;
            }
            ${reviewedPaintResponse?`// Existing ordinary class flag and both authorized plaster maps
            // must be ready. Glass/door/roof/reviewed/office/legacy stay exact.
            if(useOrdinaryPlaster && (abs(sourceFinish-4.)<.5 || abs(sourceFinish-6.)<.5)){
              ordinaryWallReliefHeight=ordinaryLowRiseHeight(vCityWindow.xy,vCityFacade.w,vCityWindowSize,aa,mod(finish,16.))*closeDetail;
              ordinaryWallReliefMask=closeDetail*(1.-smoothstep(.001,.10,coverage));
            }` :''}
          } else if(streetBase && closeDetail>0. && coverage<1.) {
            // Only the existing protected-exclusion ordinary-plaster packed
            // flag receives the subpixel mortar filter, independent of map readiness.
            bool ordinaryMortar=abs(sourceFinish-6.)<.5 && vCityPlasterMode>1.5;
            vec3 base=streetWallRelief(diffuseColor.rgb,vCityWindow.xy,vCityWindowSize,aa,mod(finish,16.),ordinaryMortar);
            diffuseColor.rgb = mix(diffuseColor.rgb,base,closeDetail*(1.-coverage));
            if(ordinaryPlinth && !roomsOn && !entryFace){
              // Preserve the original three-course street skirt grid and
              // its projection; only solid faces get the photographic stone.
              float skirt=.20+.024*mod(finish,4.);
              vec2 bond=vec2(4.,3./skirt), block=vCityWindow.xy*bond;
              block.x+=.5*mod(floor(block.y),2.);
              vec2 seam=.5-abs(fract(block)-.5),jointAA=aa*bond;
              float grout=max(ordinaryMortarStrip(seam.x,.009,jointAA.x),ordinaryMortarStrip(seam.y,.035,jointAA.y));
              float frameClear=smoothstep(.065,.10,max(d.x-vCityWindowSize.x,d.y-vCityWindowSize.y));
              plinthWeight=closeDetail*plinthDetail*(1.-smoothstep(.001,.06,coverage))*
                (1.-smoothstep(skirt-.045,skirt-.021,vCityWindow.y))*(1.-grout)*frameClear;
            }
          } else if(vCityFacade.w>=2. && vCityWindow.y>1. && closeDetail>0. && coverage<1.) {
            if(abs(sourceFinish-5.)<.5 && vCityFacade.w>3.5 && finish>=160. && finish<192.) {
              vec3 office=officeUpperRelief(diffuseColor.rgb,vCityWindow.xy,vCityWindowSize,aa,mod(finish,16.));
              diffuseColor.rgb = mix(diffuseColor.rgb,office,closeDetail*(1.-coverage));
              if(cityOrdinaryPanelReady>.5 && abs(vCityPlasterMode-1.)<.5 && !roomsOn && !entryFace){
                // This spare mode is assigned only by the existing strict
                // anonymous ordinary-office owner gate. Sample the same
                // verified CC0 cement scan used by the sage panel, but at
                // actual metre-scale repeat, without replacing office paint.
                vec2 officeCell=fract(vCityWindow.xy)-.5;
                vec2 outside=abs(officeCell)-vCityWindowSize;
                float clearance=max(outside.x,outside.y);
                float away=smoothstep(.004,.034,clearance);
                float spandrel=trimStrip(.5-abs(officeCell.y),.100,aa.y)*away;
                float pier=trimStrip(.5-abs(officeCell.x),.058,aa.x)*away;
                float floorJoint=officeJoint(.5-abs(officeCell.y)-.072,.006,aa.y);
                float panelJoint=officeJoint(.5-abs(officeCell.x)-.019,.004,aa.x);
                float headJoint=trimStrip(outside.y-.034,.012,aa.y)*(1.-smoothstep(.012,.058,outside.x));
                float jamb=trimStrip(clearance-.025,.017,max(aa.x,aa.y));
                float sill=trimStrip(officeCell.y+vCityWindowSize.y+.045,.014,aa.y)*(1.-smoothstep(.035,.070,outside.x));
                float shadow=trimStrip(officeCell.y+vCityWindowSize.y+.073,.012,aa.y)*(1.-smoothstep(.04,.075,outside.x));
                float protect=max(max(floorJoint,panelJoint),max(max(headJoint,jamb),max(sill,shadow)));
                float frameClear=smoothstep(.065,.105,clearance);
                vec2 concreteRepeat=vec2(4./.647,4./.464);
                vec2 concreteUv=vCityFacade.xy*concreteRepeat;
                panelDx=wallDx*concreteRepeat;panelDy=wallDy*concreteRepeat;
                float concreteFootprint=224.*max(length(panelDx),length(panelDy));
                panelWeight=closeDetail*max(spandrel,pier*.62)*frameClear*
                  (1.-protect)*(1.-smoothstep(.001,.06,coverage))*
                  (1.-smoothstep(6.,16.,concreteFootprint))*(1.-smoothstep(14.,44.,length(vViewPosition)));
                panelSlot=1.;
                vec2 cycle=mod(concreteUv,2.);
                panelFlip=1.-2.*step(vec2(1.),cycle);
                panelUv=1.-abs(cycle-1.);
              }
            }else{
              vec3 upper = upperWallRelief(diffuseColor.rgb,vCityWindow.xy,vCityFacade.w-(vCityFacade.w>=4.?4.:2.),vCityWindow.z,vCityWindowSize,aa,mod(finish,16.)${ordinaryCoatingMacro?',coatingAccentMask':''});
              diffuseColor.rgb = mix(diffuseColor.rgb,upper,closeDetail*(1.-coverage));
              if(ordinaryFired && !roomsOn && !entryFace){
                // Match the original projected stretcher bond (style 0)
                // or ochre fired-clay frieze (style 2). No second mortar
                // pattern: both scanned crops are brick-face interiors.
                float seed=mod(finish,16.),style=mod(seed,4.);
                if(style<.5||(style>1.5&&style<2.5)){
                  vec2 clayCell=fract(vCityWindow.xy)-.5;
                  vec2 seam=.5-abs(clayCell);
                  float panel=style<.5
                    ? trimStrip(clayCell.x,.393,aa.x)*(1.-step(.5,mod(floor(vCityWindow.x)+floor(seed*.25),3.)))
                    : trimStrip(seam.y,.169,aa.y)*trimStrip(clayCell.x,.431,aa.x);
                  vec2 repeatCount=style<.5?vec2(11.,17.):vec2(12.,10.);
                  vec2 clay=vCityWindow.xy*repeatCount;
                  if(style<.5)clay.x+=.5*mod(floor(clay.y),2.);
                  vec2 tileId=floor(clay),pos=fract(clay)-.5,fuzz=max(aa*repeatCount,vec2(.005));
                  vec2 gap=smoothstep(.479-fuzz,.479+fuzz,abs(pos));
                  float joint=max(gap.x,gap.y);
                  float clayDetail=1.-smoothstep(.009,.036,max(aa.x,aa.y));
                  float frameClear=smoothstep(.065,.105,max(d.x-vCityWindowSize.x,d.y-vCityWindowSize.y));
                  float course=trimStrip(seam.y,.029,aa.y),underside=trimStrip(clayCell.y-.453,.017,aa.y);
                  float localY=vCityFacade.w-(vCityFacade.w>=4.?4.:2.);
                  float top=(1.-localY)*vCityWindow.z;
                  float cap=trimStrip(top-.063,.041,aa.y),ledge=trimStrip(top-.133,.021,aa.y);
                  float protect=max(max(course,underside),max(cap,ledge));
                  if(style>1.5){
                    float edge=abs(pos.x)+abs(pos.y),width=max(fuzz.x,fuzz.y);
                    // Existing diamond relief remains the authored motif.
                    protect=max(protect,max(trimStrip(edge-.338,.065,width),1.-smoothstep(.267-width,.267+width,edge)));
                  }
                  firedWeight=closeDetail*clayDetail*panel*(1.-smoothstep(.001,.06,coverage))*
                    frameClear*(1.-joint)*(1.-protect)*(1.-smoothstep(18.,42.,length(vViewPosition)));
                  firedSlot=step(.5,fract(dot(tileId,vec2(.637,.279))+.39*seed));
                  firedFlip=1.-2.*mod(tileId,2.);
                  // Preserve the real fired-clay grain scale: the crops
                  // span about 17 cm x 3.7 cm. Existing authored panel
                  // cells are taller, so mirror the source vertically
                  // instead of enlarging its pores into vertical streaks.
                  float repeatsY=style<.5?5.1:8.5;
                  float vertical=(pos.y+.5)*repeatsY+2.*fract(dot(tileId,vec2(.173,.419))+.17*seed);
                  float cycleY=mod(vertical,2.);
                  firedFlip.y=1.-2.*step(1.,cycleY);
                  firedUv=vec2(.5+pos.x*firedFlip.x,1.-abs(cycleY-1.));
                  firedDx=bayDx*repeatCount*vec2(1.,repeatsY);firedDy=bayDy*repeatCount*vec2(1.,repeatsY);
                }
              }
              if(cityOrdinaryPanelReady>.5 && ordinaryFired && !roomsOn && !entryFace){
                float seed=mod(finish,16.),style=mod(seed,4.);
                if(abs(style-1.)<.5||abs(style-3.)<.5){
                  // Existing blue ceramic and sage cement panel masks.
                  // Scan only exposed face interiors; retain all authored joints.
                  panelSlot=step(2.5,style);
                  vec2 panelCell=fract(vCityWindow.xy)-.5, seam=.5-abs(panelCell);
                  float course=trimStrip(seam.y,.029,aa.y), underside=trimStrip(panelCell.y-.453,.017,aa.y);
                  float stack=mod(floor(vCityWindow.x)+floor(seed*.25),3.);
                  float side=mod(floor(vCityWindow.x)+floor(seed*.25),2.)-.5;
                  float panel=panelSlot<.5
                    ? trimStrip(panelCell.x,.405,aa.x)*(1.-course)*step(.5,stack)
                    : trimStrip(panelCell.x+side*.113,.4435,aa.x)*trimStrip(panelCell.y,.37,aa.y);
                  vec2 repeatCount=mix(vec2(9.,7.),vec2(4.,3.),panelSlot);
                  vec2 tile=vCityWindow.xy*repeatCount;
                  vec2 tileId=floor(tile),pos=fract(tile)-.5,fuzz=max(aa*repeatCount,vec2(.005));
                  vec2 gap=smoothstep(.479-fuzz,.479+fuzz,abs(pos));
                  float joint=max(gap.x,gap.y);
                  float panelDetail=1.-smoothstep(.009,.036,max(aa.x,aa.y));
                  float frameClear=smoothstep(.065,.105,max(d.x-vCityWindowSize.x,d.y-vCityWindowSize.y));
                  float localY=vCityFacade.w-(vCityFacade.w>=4.?4.:2.);
                  float top=(1.-localY)*vCityWindow.z;
                  float cap=trimStrip(top-.063,.041,aa.y),ledge=trimStrip(top-.133,.021,aa.y);
                  float protect=max(max(course,underside),max(cap,ledge));
                  panelWeight=closeDetail*panelDetail*panel*(1.-smoothstep(.001,.06,coverage))*
                    frameClear*(1.-joint)*(1.-protect)*(1.-smoothstep(18.,42.,length(vViewPosition)));
                  // Crop dimensions ~.245x.260 m ceramic, .647x.464 m
                  // cement. Mirror vertically within each authored panel.
                  float repeatsY=mix(1.75,2.25,panelSlot);
                  float vertical=(pos.y+.5)*repeatsY+2.*fract(dot(tileId,vec2(.173,.419))+.19*seed);
                  float cycleY=mod(vertical,2.);
                  panelFlip=vec2(1.-2.*mod(tileId.x,2.),1.-2.*step(1.,cycleY));
                  panelUv=vec2(.5+pos.x*panelFlip.x,1.-abs(cycleY-1.));
                  panelDx=bayDx*repeatCount*vec2(1.,repeatsY);panelDy=bayDy*repeatCount*vec2(1.,repeatsY);
                }
              }
              ${reviewedPaintResponse?`// The existing clean/weathered ordinary wall flag gates
              // metric trim slopes. Room panes, unclassified/reviewed materials,
              // office panels, legacy renderer and failed texture load stay exact.
              if(useOrdinaryPlaster && (abs(sourceFinish-4.)<.5 || abs(sourceFinish-6.)<.5)){
                float trimInset=max(d.x-vCityWindowSize.x,d.y-vCityWindowSize.y);
                float trimClearance=smoothstep(.003,.026,trimInset);
                ordinaryUpperTrim = coverage<.001 && !entryFace;
                ordinaryWallReliefHeight=ordinaryUpperWallHeight(vCityWindow.xy,vCityFacade.w-(vCityFacade.w>=4.?4.:2.),vCityWindow.z,vCityWindowSize,aa)*closeDetail*trimClearance;
                ordinaryWallReliefMask=closeDetail*(1.-smoothstep(.001,.10,coverage))*trimClearance;
                ${shutters?`#ifdef TIRANA_REFLECT_SKY
                if(shutterBay && ordinaryUpperTrim && !paneEconomy)
                  careerShutters(vCityWindow.xy,vCityWindowSize,aa,mod(finish,16.),closeDetail,
                                 diffuseColor.rgb,ordinaryWallReliefHeight);
                #endif`:''}
              }` :''}
            }
          }
          ${reviewedPaintResponse?`#ifdef TIRANA_REFLECT_SKY
          // Keep the original materials on legacy, named and reviewed
          // shells, entries, blocked ground floors and glass. Use only
          // the two previously assigned civilian trim layouts.
          bool lowTrim=packedFinish>=256.;
          if((lowTrim || streetBase) && useOrdinaryPlaster && !paintedPlaster && !entryFace &&
             !paneEconomy && closeDetail>0. && coverage<.10) {
            float edge=max(d.x-vCityWindowSize.x,d.y-vCityWindowSize.y);
            float weight=closeDetail*(1.-smoothstep(.009,.032,max(aa.x,aa.y)))
                         *(1.-smoothstep(22.,52.,length(vViewPosition)));
            if(weight>.001){
              streetTrim=coverage<.001;
              if(lowTrim){
                ordinaryWallReliefHeight=max(ordinaryWallReliefHeight,
                  weight*streetShutterHeight(vCityWindow.xy,vCityWindowSize,aa,finish));
              }else{
                float clearance=smoothstep(.003,.023,edge);
                ordinaryWallReliefHeight=weight*streetTrimHeight(vCityWindow.xy,vCityWindowSize,aa,mod(finish,16.))*clearance;
                ordinaryWallReliefMask=weight*(1.-smoothstep(.001,.10,coverage))*clearance;
              }
              // Wrap contact shade around the foot of the original wall
              // and the inner return of its window frame.
              float localY=lowTrim ? vCityFacade.w : vCityWindow.y;
              float foot=1.-smoothstep(.014,.115,localY);
              float revealShade=(1.-smoothstep(.002,.033,edge))*(1.-smoothstep(.004,.014,max(aa.x,aa.y)));
              diffuseColor.rgb*=1.-weight*max(.44*foot,.31*revealShade);
            }
          }
          #endif` :''}
          if(finish > .5 && (closeDetail > 0. || (roomsOn && coverage > .001)) &&
             (streetBase || vCityWindow.y > step(16.,mod(finish,32.)))) {
            float seed = mod(finish*13.+floor(vCityWindow.y)*17.+floor(vCityWindow.x)*23.,32.);
            if(streetBase)seed=1.+mod(finish*13.+floor(vCityWindow.x)*23.,31.);
            float style = streetBase ? 0. : floor(finish/32.);
            float transmission = 1.;
            if (closeDetail > 0.) {
              vec2 scale = 1./max(2.*vCityWindowSize,vec2(.001));
              vec2 paneUv = (cell-.5)*scale+.5;
              // Short runoff marks beneath sill corners.
              float drip = 1.-smoothstep(.008,.073+edgeAA.x,abs(d.x-vCityWindowSize.x));
              float falloff = smoothstep(-.43,-.04,paneUv.y)*(1.-smoothstep(-.06,0.,paneUv.y));
              float ledge = surround.x*(1.-smoothstep(.02,.11,abs(paneUv.y+.09)));
              diffuseColor.rgb *= 1.-closeDetail*(.24*ledge + drip*falloff*(.12+.006*seed));
              if (coverage > .001) {
                if(reversePane)paneUv.x=1.-paneUv.x;
                vec4 pane = tiranaPane(paneUv,aa*scale,style,seed,nearGlass,TIRANA_SIGHT TIRANA_STREET_ARGS);
                diffuseColor.rgb = mix(diffuseColor.rgb,pane.rgb,coverage*closeDetail);
                // Match the close mesh's fade for curtains, blinds and jambs.
                float paneDetail = (1.-smoothstep(.035,.15,max(aa.x*scale.x,aa.y*scale.y)))
                                  *(1.-smoothstep(30.,130.,length(vViewPosition)));
                transmission = mix(1.,pane.a,paneDetail);
                projectedPane = coverage*paneDetail;
                projectedGlaze = pane.a;
              }
            }
            if (roomsOn) projectedLight = tiranaRoomLight(style*32.+seed)*coverage*transmission;
          }
        }
        if(plinthWeight>.001){
          vec2 plinthCycle=mod(plinthUv,2.);
          plinthFlip=1.-2.*step(vec2(1.),plinthCycle);
          vec2 tile=1.-abs(plinthCycle-1.);
          // The old two 512-pixel slots stay at the bottom of the atlas.
          // The added isolated 256-square slot has a 16-pixel gutter.
          vec2 scale=223./vec2(1024.,cityOrdinaryPlasterAtlasHeight);
          vec2 atlasUv=(vec2(16.5,528.5)+tile*223.)/vec2(1024.,cityOrdinaryPlasterAtlasHeight);
          vec2 dx=plinthDx*plinthFlip*scale,dy=plinthDy*plinthFlip*scale;
          vec3 stone=textureGrad(cityOrdinaryPlasterColor,atlasUv,dx,dy).rgb;
          float stoneLuma=dot(stone,vec3(.2126,.7152,.0722));
          // Normalized real mineral grain retains the established base tint
          // and all authored mortar colours. Avoid a baked colour shift.
          diffuseColor.rgb *= mix(1.,clamp(stoneLuma/0.111313,.49,1.65),.88*plinthWeight);
          plinthResponse=textureGrad(cityOrdinaryPlasterResponse,atlasUv,dx,dy).rgb;
          responseWeight *= 1.-plinthWeight;
        }
        if(firedWeight>.001){
          // Two real face samples, tiled only inside the existing bricks.
          // Both 224x96 interiors occupy the formerly empty next slot.
          vec2 atlasSize=vec2(1024.,cityOrdinaryPlasterAtlasHeight);
          vec2 scale=vec2(223.,95.)/atlasSize;
          vec2 atlasUv=(vec2(272.5,528.5+128.*firedSlot)+firedUv*vec2(223.,95.))/atlasSize;
          vec2 dx=firedDx*firedFlip*scale,dy=firedDy*firedFlip*scale;
          vec3 fired=textureGrad(cityOrdinaryPlasterColor,atlasUv,dx,dy).rgb;
          float grain=dot(fired,vec3(.2126,.7152,.0722));
          // Preserve the district's red or ochre base tint and authored
          // per-brick tones. Actual fired mineral grain drives fine contrast.
          float contrast=clamp(1.+(grain/mix(.167708,.148767,firedSlot)-1.)*1.65,.50,1.55);
          diffuseColor.rgb *= mix(1.,contrast,.93*firedWeight);
          firedResponse=textureGrad(cityOrdinaryPlasterResponse,atlasUv,dx,dy).rgb;
          responseWeight *= 1.-firedWeight;
        }
        if(panelWeight>.001){
          // Two real joint-free scan faces in the remaining free atlas slots.
          vec2 atlasSize=vec2(1024.,cityOrdinaryPlasterAtlasHeight);
          vec2 scale=vec2(223.)/atlasSize;
          vec2 atlasUv=(vec2(528.5+256.*panelSlot,528.5)+panelUv*223.)/atlasSize;
          vec2 dx=panelDx*panelFlip*scale,dy=panelDy*panelFlip*scale;
          vec3 photo=textureGrad(cityOrdinaryPlasterColor,atlasUv,dx,dy).rgb;
          float grain=dot(photo,vec3(.2126,.7152,.0722));
          float contrast=clamp(1.+(grain/mix(.358618,.321848,panelSlot)-1.)*1.55,.65,1.42);
          diffuseColor.rgb*=mix(1.,contrast,.92*panelWeight);
          panelResponse=textureGrad(cityOrdinaryPlasterResponse,atlasUv,dx,dy).rgb;
          responseWeight*=1.-panelWeight;
        }
        // Ordinary anonymous render-only walls: broad coating variance and faint
        // moisture tracks, at metre-scale. No extra samples or geometry.
        float wearWeight = vCityWallWeather * (1.-wallCoverage) *
          (1.-smoothstep(25.,100.,length(vViewPosition)));
        float wear = 0.;
        if (wearWeight > .001) {
          float dx = abs(wallDx.x)+abs(wallDy.x);
          float coatingPatch = sin(vCityFacade.x*4.7+sin(vCityFacade.y*2.3)) *
                        sin(vCityFacade.y*3.1+vCityFacade.x*.7);
          float streak = pow(max(0.,sin(vCityFacade.x*19.4+sin(vCityFacade.x*4.9))),4.)
                        * (.5+.5*sin(vCityFacade.y*1.8+vCityFacade.x*.8))
                        * (1.-smoothstep(.012,.06,dx));
          wear = wearWeight*(.085*coatingPatch-.065*streak);
          diffuseColor.rgb *= 1.+wear;
        }
        ${ordinaryCoatingMacro?`
        float ordinaryCoatingContrast = 0.;
        // Reuse the real weathered plaster tile already in the current atlas.
        // Read its lower-frequency coating variation at a building scale,
        // without changing the underlying wall UV, paint hue or pane layout.
        vec2 macroMetres=vCityFacade.xy*.58;
        vec2 macroCycle=mod(macroMetres,2.);
        vec2 macroTile=1.-abs(macroCycle-1.);
        vec2 macroFlip=1.-2.*step(vec2(1.),macroCycle);
        vec2 macroDx=dFdx(macroMetres), macroDy=dFdy(macroMetres);
        vec2 apertureBorder=abs(fract(vCityWindow.xy)-.5)-vCityWindowSize;
        float insetClearance=max(apertureBorder.x,apertureBorder.y);
        float frameClearance=vCityWindow.z>.5?smoothstep(.065,.103,insetClearance):1.;
        float baseClearance=smoothstep(1.04,1.20,vCityWindow.y);
        float accentClearance=1.-smoothstep(.001,.025,coatingAccentMask);
        float macroWeight=cityOrdinaryCoatingEnabled>.5&&tiranaGlassWeather.y<.10&&useOrdinaryPlaster&&!paintedPlaster&&!roomsOn&&${shutters?'packedFinish':'vCityWindow.w'}<256.
          ? (1.-smoothstep(24.,78.,length(vViewPosition)))*pow(1.-wallCoverage,2.)*frameClearance*baseClearance*accentClearance
          : 0.;
        if(macroWeight>.005){
          vec2 macroScale=447./vec2(1024.,cityOrdinaryPlasterAtlasHeight);
          vec2 macroUv=vec2(.5,0.)+(vec2(32.5)+macroTile*447.)/vec2(1024.,cityOrdinaryPlasterAtlasHeight);
          vec3 coating=textureGrad(cityOrdinaryPlasterColor,macroUv,macroDx*macroFlip*macroScale,macroDy*macroFlip*macroScale).rgb;
          // Weathered slot linear luminance mean measured ~.481. Do not
          // paint the facade a new hue or imprint anything on the glazing.
          ordinaryCoatingContrast=macroWeight*clamp((dot(coating,vec3(.2126,.7152,.0722))-.4814)*1.85,-.21,.16);
          diffuseColor.rgb *= 1.+ordinaryCoatingContrast;
        }` : ''}
        totalEmissiveRadiance *= projectedLight;
        ${modeledGlass&&reviewedPaintResponse ? ringCurtainGLSL : ""}
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, clamp(responseTexel.b, .59, 1.0), responseWeight * .45);
        if (taggedExterior && !reviewedPaint) {
          roughnessFactor = sourceFinish>14.5 ? .30 : abs(sourceFinish-10.)<.5 ? .17 : abs(sourceFinish-11.)<.5 ? .39 :
                            abs(sourceFinish-12.)<.5 ? .82 : abs(sourceFinish-13.)<.5 ? .57 : .78;
          if (paintedPlaster) roughnessFactor = mix(roughnessFactor,clamp(responseTexel.b,.59,1.),responseWeight*.45);
        }
        // Keep plaster grain and roughness off the projected glazing.
        roughnessFactor=mix(roughnessFactor,clamp(plinthResponse.b,.59,1.),plinthWeight*.65);
        roughnessFactor=mix(roughnessFactor,clamp(firedResponse.b,.59,1.),firedWeight*.65);
        roughnessFactor=mix(roughnessFactor,clamp(panelResponse.b,.40,1.),panelWeight*.85);
        roughnessFactor=mix(roughnessFactor,clamp(brickMicroResponse.b,.59,1.),brickMicroWeight*.8);
        roughnessFactor=mix(roughnessFactor,clamp(stoneMicroResponse.b,.59,1.),stoneMicroWeight*.75);
        roughnessFactor=mix(roughnessFactor,clamp(cementMicroResponse.b,.59,1.),cementMicroWeight*.75);
        if (wearWeight > .001) roughnessFactor=clamp(roughnessFactor-wear*.35,.04,1.);
        ${ordinaryCoatingMacro?'if(abs(ordinaryCoatingContrast)>.000001) roughnessFactor=clamp(roughnessFactor+ordinaryCoatingContrast*.29,.04,1.);':''}
        roughnessFactor=mix(roughnessFactor,mix(.74,.25,projectedGlaze),projectedPane);
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        if (taggedExterior) metalnessFactor = abs(sourceFinish-11.)<.5 ? .63 : 0.;
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 surfaceNormal = normal;
        #include <normal_fragment_maps>
        if (taggedExterior) normal = surfaceNormal;
        else if (projectedPane > 0.) normal = normalize(mix(normal,surfaceNormal,projectedPane));
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
        ${reviewedPaintResponse?`// Evaluate derivatives outside varying control flow to keep
        // neighbouring GL fragments coherent. The scalar height is zero
        // on all nonordinary/uncoded and fallback surfaces.
        vec2 ordinaryWallD = vec2(dFdx(ordinaryWallReliefHeight),dFdy(ordinaryWallReliefHeight));
        if (ordinaryWallReliefMask>.001 && projectedPane<.001) {
          vec3 r1=cross(q1,surfaceNormal), r2=cross(surfaceNormal,q0);
          float det=dot(q0,r1);
          if(abs(det)>1e-10){
            vec3 gradient=sign(det)*(r1*ordinaryWallD.x+r2*ordinaryWallD.y)/abs(det);
            gradient*=min(1.,.45/max(length(gradient),1e-8));
            normal=normalize(normal-gradient*ordinaryWallReliefMask);
          }
        }` :''}
        if(plinthWeight>.001){
          vec3 a=cross(q1,normal),b=cross(normal,q0);
          vec3 u=a*plinthDx.x+b*plinthDy.x,v=a*plinthDx.y+b*plinthDy.y;
          float basis=max(dot(u,u),dot(v,v));
          vec2 tilt=(plinthResponse.rg*2.-1.)*plinthFlip*plinthWeight*.42;
          if(basis>1e-9)normal=normalize(normal+(u*tilt.x+v*tilt.y)*inversesqrt(basis));
        }
        if(firedWeight>.001){
          vec3 a=cross(q1,normal),b=cross(normal,q0);
          vec3 u=a*firedDx.x+b*firedDy.x,v=a*firedDx.y+b*firedDy.y;
          float basis=max(dot(u,u),dot(v,v));
          vec2 tilt=(firedResponse.rg*2.-1.)*firedFlip*firedWeight*.48;
          if(basis>1e-9)normal=normalize(normal+(u*tilt.x+v*tilt.y)*inversesqrt(basis));
        }
        if(panelWeight>.001){
          vec3 a=cross(q1,normal),b=cross(normal,q0);
          vec3 u=a*panelDx.x+b*panelDy.x,v=a*panelDx.y+b*panelDy.y;
          float basis=max(dot(u,u),dot(v,v));
          vec2 tilt=(panelResponse.rg*2.-1.)*panelFlip*panelWeight*mix(.35,.65,panelSlot);
          if(basis>1e-9)normal=normalize(normal+(u*tilt.x+v*tilt.y)*inversesqrt(basis));
        }
        if(brickMicroWeight>.001){
          vec3 a=cross(q1,normal),b=cross(normal,q0);
          vec3 u=a*brickMicroDx.x+b*brickMicroDy.x,v=a*brickMicroDx.y+b*brickMicroDy.y;
          float basis=max(dot(u,u),dot(v,v));
          vec2 tilt=(brickMicroResponse.rg*2.-1.)*brickMicroFlip*brickMicroWeight*.55;
          if(basis>1e-9)normal=normalize(normal+(u*tilt.x+v*tilt.y)*inversesqrt(basis));
        }
        if(stoneMicroWeight>.001){
          vec3 a=cross(q1,normal),b=cross(normal,q0);
          vec3 u=a*stoneMicroDx.x+b*stoneMicroDy.x,v=a*stoneMicroDx.y+b*stoneMicroDy.y;
          float basis=max(dot(u,u),dot(v,v));
          vec2 tilt=(stoneMicroResponse.rg*2.-1.)*stoneMicroFlip*stoneMicroWeight*.46;
          if(basis>1e-9)normal=normalize(normal+(u*tilt.x+v*tilt.y)*inversesqrt(basis));
        }
        if(cementMicroWeight>.001){
          vec3 a=cross(q1,normal),b=cross(normal,q0);
          vec3 u=a*cementMicroDx.x+b*cementMicroDy.x,v=a*cementMicroDx.y+b*cementMicroDy.y;
          float basis=max(dot(u,u),dot(v,v));
          vec2 tilt=(cementMicroResponse.rg*2.-1.)*cementMicroFlip*cementMicroWeight*.62;
          if(basis>1e-9)normal=normalize(normal+(u*tilt.x+v*tilt.y)*inversesqrt(basis));
        }
        if (responseWeight > 0.0) {
          vec3 q1Perp = cross(q1, normal), q0Perp = cross(normal, q0);
          vec3 u = q1Perp * uvDx.x + q0Perp * uvDy.x;
          vec3 v = q1Perp * uvDx.y + q0Perp * uvDy.y;
          float basis = max(dot(u,u), dot(v,v));
          vec2 tilt = (responseTexel.rg * 2.0 - 1.0) * detailFlip * responseWeight * (paintedPlaster ? .60 : .44);
          if (basis > 0.000000001) normal = normalize(normal + (u * tilt.x + v * tilt.y) * inversesqrt(basis));
        }
      `)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if defined(TIRANA_REFLECT_SKY) && NUM_DIR_LIGHTS == 1
          float wallSun=smoothstep(.65,2.55,directionalLights[0].color.r);
          if((ordinaryUpperTrim && !paneEconomy || streetTrim) && wallSun>0. && length(vViewPosition)<64.){
            // Sill underside, extra end return and course in bay units.
            // Single-tier walls have no inter-storey course.
            vec3 profile=streetTrim ? (packedFinish>=256. ? vec3(.052,.005,2.) : vec3(.075,.023,.413))
                                    : vec3(.075,.022,.47);
            float shade=projectedTrimShade(directionalLights[0].direction,q0,q1,
                                           vCityWindow.xy,vCityWindowSize,bayDx,bayDy,profile);
            reflectedLight.directDiffuse*=1.-wallSun*shade;
            reflectedLight.directSpecular*=1.-wallSun*shade;
          }
        #endif`);
  };
  material.needsUpdate = true;
  const ready = loadTextures ? loadPhotograph(CITY_FACADE_ATLAS).then(texture => {
    if (dead) { texture.dispose(); return false; }
    atlas.value = texture;
    texture.colorSpace = T.SRGBColorSpace;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.anisotropy = 2;
    atlasReady.value = 1;
    return true;
  }, () => false) : Promise.resolve(false);
  // Existing callers that inject a test loader can test both textures via an
  // explicit fourth argument; they do not implicitly get an extra pending job.
  const readyResponse = loadTextures && loadResponse ? loadResponse(CITY_FACADE_RESPONSE).then(texture => {
    if (dead) { texture.dispose(); return false; }
    texture.colorSpace = T.NoColorSpace;
    texture.minFilter = T.LinearMipmapLinearFilter; texture.magFilter = T.LinearFilter;
    texture.anisotropy = 2;
    responseAtlas.value = texture;
    responseReady.value = 1;
    return true;
  }, () => false) : Promise.resolve(false);
  // Optional static pair: leave the previous material active until both maps
  // are ready. Existing injected loaders retain their original two-map contract.
  const installPlasterPair=(extended:boolean,fired=false,panels=false)=>startOptionalStartupPair([
    ()=>defaultTextureLoader(panels?ORDINARY_PANEL_COLOR:fired?ORDINARY_FIRED_COLOR:extended?ORDINARY_PLINTH_COLOR:ORDINARY_PLASTER_COLOR),
    ()=>defaultTextureLoader(panels?ORDINARY_PANEL_RESPONSE:fired?ORDINARY_FIRED_RESPONSE:extended?ORDINARY_PLINTH_RESPONSE:ORDINARY_PLASTER_RESPONSE)
  ],(a,b)=>{
    const height=extended?768:512;
    if(a.image?.width!==1024||b.image?.width!==1024||a.image?.height!==height||b.image?.height!==height)throw Error('Invalid ordinary facade atlas');
    a.colorSpace=T.SRGBColorSpace; b.colorSpace=T.NoColorSpace;
    for(const map of [a,b]){map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=2;}
    plasterColor.value=a;plasterResponse.value=b;plasterAtlasHeight.value=height;
    plasterReady.value=1;plinthReady.value=extended?1:0;firedReady.value=fired?1:0;panelScanReady.value=panels?1:0;
  },map=>map.dispose());
  let plasterGate=loadTextures&&!load&&reviewedPaintResponse?installPlasterPair(true,true,true):undefined;
  const readyPlaster=plasterGate?.ready.then(async ok=>{
    if(ok||dead)return ok;
    // Preserve v3 scanned clay when the new ceramic/cement pair fails.
    plasterGate=installPlasterPair(true,true);
    const fired=await plasterGate.ready;
    if(fired||dead)return fired;
    // Both prior pairs remain independent atomic fallbacks. If the new
    // fired-clay strip is unavailable, preserve the existing granite.
    plasterGate=installPlasterPair(true);
    const granite=await plasterGate.ready;
    if(granite||dead)return granite;
    plasterGate=installPlasterPair(false);
    return plasterGate.ready;
  })??Promise.resolve(false);
  return { ready, readyResponse, readyPlaster, setOrdinaryCoating(supported:boolean, high:boolean) {
    if(dead)return;
    const next=supported===true&&reviewedPaintResponse&&modeledGlass;
    coatingEnabled.value=next&&high===true?1:0;
    if(next!==coatingSupported){coatingSupported=next;material.needsUpdate=true;}
  }, dispose() {
    if (dead) return;
    dead = true;
    plasterGate?.cancel();
    material.onBeforeCompile = oldCompile;
    material.customProgramCacheKey = oldKey;
    material.needsUpdate = true;
    atlas.value?.dispose(); atlas.value = null; atlasReady.value = 0;
    responseAtlas.value?.dispose(); responseAtlas.value = null; responseReady.value = 0;
    plasterColor.value?.dispose();plasterColor.value=null;plasterResponse.value?.dispose();plasterResponse.value=null;plasterReady.value=0;plinthReady.value=0;firedReady.value=0;panelScanReady.value=0;plasterAtlasHeight.value=512;
  }};
}
