import {abdiPavingAxis,ministryCarriageway,ministryPaving,ministryBondGLSL,ministryGutterGLSL} from './ministryApproaches';
import {RoadExposure} from '../tirana-environment/RoadExposure';
import {STREET_MOTTLE_GLSL} from './asphaltShoulder';
import {applyCloseStreetScan,closeStreetRange} from './closeStreetScan';
import {SidewalkTreeSoil,isTreeSoilPavement} from './sidewalkTreeSoil';
import {DURRES_RETAIL_SURFACE_WEIGHT_GLSL} from './durresRetailFinish';
import {reviewedBridgePavingFor} from '../tirana-environment/reviewedBridgePaving.mjs';
import {squarePathContact,SQUARE_CONTACT_PATH_Y,SQUARE_CONTACT_PATH_DETAIL_Y} from '../tirana-environment/squarePavingContact';
import {StreetCovers,fittedCover} from './StreetCovers';
import {CrossingSlopes,CurbBatch,CURB_STYLE,PATH_LEVEL,ROAD_LEVEL} from './sidewalkLevels';
import {SIDEWALK_HEIGHT} from '../tiranastreets/shared/streetLayout.mjs';
import {coversCrossing,streetDetailsFor} from '../tirana-street-detail/sharedRoadDetails.mjs';
import {CITY_RADIUS, CITY_CACHE, runCityWork} from '../tiranastreets/renderSettings';
import {appendGroundTriangle,drapeGeometry} from '../tirana-east/drapeGeometry';
import {urbanDistance} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {streetSurfaceStyle,streetProjection,reviewedSurface} from './streetCorridorMaterial.mjs';
import {appendStreetStrip,compactStreetIndices,samplePaving} from './streetSampling';
import {reviewedAreaPathDuplicate} from './reviewedAreaPath';
import {refineSurface} from '../tirana-east/refineSurface';
import {alignWalkReliefSteps,publishWalkReliefMesh,WALK_RELIEF_DIRECT_SPAN} from './walkReliefSampling';
import {CellWorkQueue} from './cellWorkQueue.mjs';
import {EnvironmentMaterials} from '../tirana-environment/EnvironmentMaterials';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {surfaceGeometry} from '../tirana-environment/riverGeometry';
import {staticRoadBends,roadRing,splitRoadCells,junctionCutSteps,cutJunctionStrip,type Road} from '../tirana-environment/roadSurfaceCore.mjs';
import {asphaltFinish,streetWearBands,warpAsphaltUV} from '../tirana-environment/asphaltWear.mjs';
import {asphaltWearShader} from '../tirana-environment/asphaltMask';
import {alignPavement,grassMedian,pavementFinish,pathAggregate,PAVEMENT_FINISH_GLSL} from '../tirana-environment/pavementFinish.mjs';
import {URBAN_ASPHALT} from '../tirana-environment/urbanDaylight.mjs';
import {wetStreetPresentation} from '../tirana-environment/wetStreetPresentation.mjs';
import {bindSky} from '../tirana-environment/vehicleSky';
import {carriagewayEdgeCuts,footingsForCell,type PanelGrid} from '../tirana-environment/streetEdgeFit';
import {groundFootprints,pavingCell,prepareRoadSurfaceIndex} from '../tirana-environment/roadSurfaceRegistry';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
type Cell={key:string;x:number;z:number;roads:Road[];bounds:number[];root?:T.Group;paving?:T.Mesh;used?:number};
type District={key:string;roads:Road[];bounds:number[];root?:T.Group;used:number};
const ASPHALT_REPEAT_METRES=URBAN_ASPHALT.repeatMetres, PAVEMENT_REPEAT_METRES=3;
// CinematicAtmosphere scales the material's dry uniform linearly with rain film.
const ROAD_FILM_DELTA=URBAN_ASPHALT.roughness*(1-wetStreetPresentation(1,1).roughnessScale);
const SURFACE_RADIUS=2200, RETAIN_RADIUS=2700, DISTRICT_CACHE=64;
const SURFACE_FLOATS=3072*3, TRIANGLE_CHUNK_FLOATS=64*9;
const districtKey=({a,b}:Road)=>`${Math.floor((a[0]+b[0])/1920)}:${Math.floor((a[1]+b[1])/1920)}`;
const flatBatch=()=>({positions:[] as number[],indices:[] as number[],styles:[] as number[]});
const distanceToBounds=(viewer:{x:number;z:number},b:number[])=>Math.hypot(Math.max(b[0]-viewer.x,0,viewer.x-b[2]),Math.max(b[1]-viewer.z,0,viewer.z-b[3]));

/** Break up repeated micro textures at street/block scale. Coordinates come
 * from the existing surface geometry (metres), not UVs or camera position, so
 * adjacent cells and district reloads produce exactly the same surface tone.
 * The optional baked asphalt field adds no geometry or per-frame CPU work. */
type PathAsphaltScan={map:{value:T.Texture|null};normalMap:{value:T.Texture|null};roughnessMap:{value:T.Texture|null};ready:{value:number}};
function createPathAsphaltScan():PathAsphaltScan{
 return {map:{value:null},normalMap:{value:null},roughnessMap:{value:null},ready:{value:0}};
}
function settlePathAsphaltScan(scan:PathAsphaltScan,key:'map'|'normalMap'|'roughnessMap',texture:T.Texture){
 scan[key].value=texture;
 scan.ready.value=scan.map.value&&scan.normalMap.value&&scan.roughnessMap.value?1:0;
}
// The ninth bit lives only in the temporary JS strip arrays. Preserve both
// original bytes verbatim, including after a drape or a junction cut.
const REPAIR=256, GUTTER=512;
export function careerRepairEligible(r:Road,finish:number,bands:number) {
 if((finish!==0&&finish!==23)||r.walk||r.cycle||r.bridge||r.tunnel||r.reviewedSurface||
    !Number.isFinite(r.w)||r.w<2.5||r.w>21||
    !Number.isFinite(r.a[0]+r.a[1]+r.b[0]+r.b[1]))return false;
 const tags=r.tags;
 // Keep unsupported or unspecified surfaces. The legacy centre has a
 // separate, positive asphalt gate in streetWearBands.
 if((tags?.surface??r.surface)!=='asphalt'&&(tags||r.surface!=null||!bands))return false;
 if(Number(r.layer??tags?.layer??0)!==0||r.smoothness||tags?.smoothness||r.construction||tags?.construction||
    tags?.highway==='construction'||tags?.crossing||tags?.footway==='crossing'||
    tags?.ford||tags?.bridge||tags?.tunnel||r.covered||tags?.covered||
    ['no','private'].includes(r.access??tags?.access))return false;
 return !coversCrossing(r.a,r.b,r.w,.12);
}

// Short strips of resealed binder, fractured at the edge. The same world-
// metre cut controls pigment, specular response, surface slope and runoff.
// Reuse QA 171's mipmapped field in a second projection, only up close.
const careerRepairGLSL=`
    vec2 repairDx=dFdx(vUrbanSurface),repairDy=dFdy(vUrbanSurface);
    float repairPixel=max(foot.x,foot.y);
    ${ministryGutterGLSL}
    if(vCareerRepair>.5 && vCareerRepair<1.5 && closeStreetRange>0. && repairPixel<.085){
     float local=1.-smoothstep(closeStreetRange,closeStreetRange*2.5,length(vViewPosition));
     if(local>0.){
      const mat2 axes=mat2(.96,-.28,.28,.96);
      vec2 q=axes*vUrbanSurface;
      vec2 field=textureGrad(tiranaBinder,q/6.,axes*repairDx/6.,axes*repairDy/6.).rg-.5;
      vec2 cell=q/vec2(11.,5.);
      vec2 key=fract(mat2(.317,.795,-.651,.253)*floor(cell)+.37);
      vec2 p=(fract(cell)-.35-.3*key)*vec2(11.,5.);
      vec2 side=abs(p)-vec2(1.08+1.67*key.x,.19+.37*key.y);
      float cut=max(side.x,side.y)+dot(field,vec2(.105,.062));
      float weight=step(.47,key.y)*local*(1.-smoothstep(.035,.085,repairPixel));
      float infill=weight*(1.-smoothstep(-.013,.013+repairPixel,cut));
      float seam=weight*(1.-smoothstep(.009,.027+repairPixel,abs(cut)))*
                 (1.-smoothstep(.012,.044,repairPixel));
      float grain=local*dot(field,vec2(.25,.17));
      trafficWear*=vec2(1.+grain-.24*infill-.32*seam,1.+.38*grain-.09*infill-.18*seam);
      vec2 outward=side.x>side.y?vec2(sign(p.x),0.):vec2(0.,sign(p.y));
      asphaltTilt-=transpose(axes)*outward*sign(cut)*seam*.31;
      tiranaRunoff=max(tiranaRunoff,.33*infill+.62*seam);
     }
    }`;

export function applyStreetWeathering(material:T.MeshStandardMaterial,amount:number,pavement=false,reviewStreetFinish=false,treeRim=false,pathScan?:PathAsphaltScan,closeRange?:{value:number},exposure?:RoadExposure,careerDetail=false){
 material.onBeforeCompile=(shader,renderer)=>{
  // A known asphalt walkway must not inherit a concrete paving map. Reuse
  // the already resident road scan only on renderers with ample sampler space.
  // No new texture load or clone; incomplete scans retain the existing finish.
  const career=careerDetail&&closeRange&&!treeRim&&renderer?.capabilities?.isWebGL2&&
    renderer.capabilities.maxTextures>=16&&renderer.capabilities.precision==='highp';
  const ministry=careerDetail&&pavement&&!treeRim;
  if(careerDetail&&!pavement)bindSky(shader,renderer);
  const repair=career&&!pavement&&!!material.roughnessMap;
  const scan=Boolean(pavement&&!treeRim&&pathScan&&renderer?.capabilities?.isWebGL2&&renderer.capabilities.maxTextures>=16&&renderer.capabilities.precision==='highp');
  if(scan&&pathScan){
   shader.uniforms.pathAsphaltMap=pathScan.map;
   shader.uniforms.pathAsphaltNormal=pathScan.normalMap;
   shader.uniforms.pathAsphaltRough=pathScan.roughnessMap;
   shader.uniforms.pathAsphaltReady=pathScan.ready;
  }
  shader.uniforms.urbanWear={value:amount};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>
    varying vec2 vUrbanSurface;
    ${treeRim?'attribute vec2 treeBrickUv; varying vec2 vTreeBrickUv;':''}
    ${repair?'attribute float careerRepair; varying float vCareerRepair;':''}
    attribute vec2 corridorMaterial;
    varying vec2 vCorridorMaterial;
    ${pavement?'varying vec3 vPaving;':'varying float vStreetBands;'}`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vUrbanSurface=position.xz;
    ${treeRim?'vTreeBrickUv=treeBrickUv;':''}
    ${repair?'vCareerRepair=careerRepair;':''}
    vCorridorMaterial=corridorMaterial;
    ${pavement?`vPaving=vec3(uv*${PAVEMENT_REPEAT_METRES.toFixed(1)},floor(corridorMaterial.x/32.));
    vCorridorMaterial.x-=32.*vPaving.z;`:`vStreetBands=floor(corridorMaterial.x/32.);
    vCorridorMaterial.x-=32.*vStreetBands;`}`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    varying vec2 vUrbanSurface;
    uniform float urbanWear;
    ${repair?'varying float vCareerRepair;':''}
    ${scan?'uniform sampler2D pathAsphaltMap; uniform sampler2D pathAsphaltNormal; uniform sampler2D pathAsphaltRough; uniform float pathAsphaltReady;':''}
    ${treeRim?'varying vec2 vTreeBrickUv;':''}
    ${reviewStreetFinish?DURRES_RETAIL_SURFACE_WEIGHT_GLSL:''}
    ${pavement?'varying vec3 vPaving; vec2 jointTilt=vec2(0.); float stoneEdge=0.;'+PAVEMENT_FINISH_GLSL:'varying float vStreetBands;'+asphaltWearShader(material,shader,renderer)}
    varying vec2 vCorridorMaterial;
    vec2 stoneBond(vec2 metres,vec2 metresAA,vec2 tile,float stagger){
    ${treeRim?`
     vec2 brickGap=vec2(abs(fract(vTreeBrickUv.x+.5)-.5),min(vTreeBrickUv.y,1.-vTreeBrickUv.y));
     vec2 px=max(fwidth(vTreeBrickUv),vec2(.001));
     vec2 mortar=1.-smoothstep(vec2(.015,.025),vec2(.017,.031)+px,brickGap);
     float fade=1.-smoothstep(.10,.42,max(px.x,px.y));
     float hue=fract(floor(vTreeBrickUv.x)*.38197+dot(floor(metres),vec2(.127,.29)))-.5;
     return vec2(max(mortar.x,mortar.y),hue*.62)*fade;
    `:`
     vec2 uv=metres/tile;
     vec2 aa=clamp(metresAA/tile,.001,.45);
     uv.x+=stagger*mod(floor(uv.y),2.0);
     /* close-street-bond */
     vec2 line=1.0-smoothstep(vec2(.012),vec2(.012)+aa,abs(fract(uv+.5)-.5));
     /* close-street-concrete */
     vec2 cell=fract(floor(uv)*vec2(.1031,.1379));
     float variation=vCorridorMaterial.x>.5&&vCorridorMaterial.x<18.5
      ? fract(dot(floor(uv),vec2(.2187,.3413))) : fract(19.19*dot(cell,cell.yx+.33));
     float fade=1.0-smoothstep(.09,.3,max(aa.x,aa.y));
     ${pavement?`if(vCorridorMaterial.x<16.5||(vCorridorMaterial.x>26.5&&vCorridorMaterial.x<28.5)${ministry?'||abs(vCorridorMaterial.x-24.)<1.5':''}){
      line=tiranaStoneJoint(uv,tile,metresAA,jointTilt);
      stoneEdge=max(line.x,line.y)+length(jointTilt);
     }`:''}
     return vec2(max(line.x,line.y),variation-.5)*fade;`}
    }
    float urbanMottle(vec2 p);
    vec3 urbanCorridorTone(vec2 metres){
     vec2 metresAA=fwidth(metres);
     float style=vCorridorMaterial.x;
     float pixel=max(metresAA.x,metresAA.y);
     // Ground materials not already covered by an authored corridor. The
     // IDs mirror STREET_FINISH. Stone beds are continuous across cell seams.
     if(style>18.5 && style<21.5){
      if(style>19.5 && style<20.5){
       float grain=urbanMottle(metres*3.9);
       ${pavement?`
       float code=vCorridorMaterial.y;
       bool soil=code<63., gravel=code>158., fine=code>222.;
       vec3 bed=soil?vec3(.92,.745,.56):gravel?vec3(1.21,1.19,1.14):vec3(1.16,.97,.71);
       float variation=.83+.34*grain;
       // Small irregular facets register at walking distance, disappearing
       // before the pixel footprint is wide enough to shimmer at speed.
       float scale=fine?32.:gravel?14.:21.;
       if(pixel*scale<.54){
        vec2 uv=mat2(.8,.6,-.6,.8)*metres*scale;
        vec2 seed=fract(floor(uv)*mat2(.167,.821,-.713,.369));
        vec2 d=fract(uv)-.5-.39*(seed-.5);
        d.y+=.32*d.x;
        float fleck=1.-smoothstep(.10,.29,length(d));
        float facet=fract(dot(seed,vec2(7.17,19.47)))-.5+.87*d.y;
        variation+=fleck*facet*(gravel?1.08:.61)*(1.-smoothstep(.07,.54,pixel*scale));
       }
       return bed*variation;
       `:'return vec3(1.67,1.35,1.04)*(.88+.24*grain);'}
      }
      bool pavers=style>20.5;
      vec2 bond=stoneBond(metres,metresAA,pavers?vec2(.34,.18):vec2(1.65,1.12),pavers ? .5 : 0.);
      vec3 concrete=${pavement?'vec3(1.17,1.15,1.11)':'vec3(1.53,1.49,1.4)'};
      vec3 stone=${pavement?'vec3(1.31,1.21,1.08)':'vec3(1.61,1.43,1.23)'};
      return (pavers?stone:concrete)*(1.-.34*bond.x+.21*bond.y);
     }
     ${pavement?`
     // Contrast and bonding are authored art; the existing pavement normal
     // and roughness maps still set the fine relief.
     vec3 palette; vec2 tile; float stagger;
     float across=vCorridorMaterial.y;
     float aa=clamp(fwidth(across),.001,.5);
     if(style>${(CURB_STYLE-.5).toFixed(1)}){
      // Carry the 96 cm top joints over the bevel and down the face.
      float along=vPaving.x/.96;
      float cut=abs(fract(along+.5)-.5)*.96;
      float spread=clamp(fwidth(vPaving.x),.001,.16);
      vec2 seam=tiranaCurbJoint(cut,spread);
      jointTilt.x=.39*sign(fract(along)-.5)*seam.y;
      stoneEdge=seam.x+seam.y;
      float fade=1.-smoothstep(.023,.11,spread);
      // The second byte is the height of the kerb above the adjacent
      // road, in mm. Ground contact follows ramps as well as level runs.
      float height=across*.001;
      float above=height-vPaving.y;
      float wash=smoothstep(.032,.16,vPaving.y);
      float contact=1.-smoothstep(.001,.034,above);
      float silt=0.;
      if(above<.09 && fade>0.){
       float fleck=tiranaStoneGrain(vPaving.xy*vec2(13.,42.));
       float run=tiranaStoneGrain(vec2(vPaving.x*2.4,0.));
       float film=1.-smoothstep(.005,.052,above-.033*run-.018*fleck);
       silt=film*fade*(.54+.43*fleck+.34*seam.x);
      }
      vec3 foot=(1.-.46*contact*fade)*(1.-vec3(.29,.39,.49)*silt);
      float wear=tiranaCopingWear(vPaving.x,vPaving.y,max(spread,fwidth(vPaving.y)));
      foot*=1.-.38*wear;
      float hue=fract(floor(along)*.38197)-.5;
      return foot*vec3(1.42,1.43,1.41)*((1.-.49*wash)*(1.+fade*.23*hue-.59*seam.x+.09*seam.y));
     }
     ${ministry?ministryBondGLSL:''}
     if(style>25.5){
      // Surface selection is per clipped side. Asphalt paths and verge
      // strips have no regular joints. Pavers retain the granite edge.
      if(style<26.5||(style>28.5&&style<29.5)){
       // Opposing carriageways can share a narrow untiled central verge.
       // World-space grain gives both donors identical depth-tie colours.
       float grain=urbanMottle(metres*4.6)-.5;
       float detail=0.;
       if(pixel<.023){
        vec2 uv=metres*79.;
        vec2 f=fract(uv);
        f=f*f*(3.-2.*f);
        vec2 seed=fract(floor(uv)*mat2(.167,.821,-.713,.369));
        vec4 x=fract(seed.x+vec4(0.,.167,-.713,-.546));
        vec4 y=fract(seed.y+vec4(0.,.821,.369,1.19));
        vec4 grit=fract((x*(y+.423)+y*(x+.423))*17.6)-.5;
        vec2 row=mix(grit.xz,grit.yw,f.x);
        detail=mix(row.x,row.y,f.y)*(1.-smoothstep(.004,.023,pixel));
       }
       if(style<26.5)return vec3(.47,.53,.62)*(1.+.23*grain+.26*detail);
       // Untiled verges don't use lateral distance. Reserve byte 255
       // for the planted median so opposite donors share world-space grain.
       if(across>254.5)return mix(vec3(.28,.45,.13),vec3(.55,.64,.24),
        urbanMottle(metres*1.7))*(1.+.52*grain+.76*detail);
       return vec3(.79,.725,.64)*(.99+.27*grain+.67*detail);
      }
      if(style>29.5){
       float grain=urbanMottle(metres*4.6);
       vec2 stone=stoneBond(metres,metresAA,vec2(.09,.075),.5);
       return vec3(1.04,.97,.87)*(.91+.16*grain-.27*stone.x+.58*stone.y);
      }
      bool sett=style<27.5;
      vec2 unit=sett?vec2(.173,.128):vec2(.28,.14);
      vec2 bond=stoneBond(metres,metresAA,unit,.5);
      vec3 stone=sett?vec3(1.09,1.12,1.15):vec3(1.29,1.24,1.17);
      return stone*(1.-.48*bond.x+(sett?.47:.25)*bond.y);
     }
     if(style>21.5 && style<22.5){
      float tread=fract(across);
      float face=1.-smoothstep(.06,.09+aa,tread);
      float lip=1.-smoothstep(.025,.045+aa,abs(tread-.22));
      float fade=1.-smoothstep(.12,.43,aa);
      return vec3(1.27,1.21,1.15)*(1.+fade*(.32*lip-.53*face));
     }
     if(style<.5){
      vec2 bond=stoneBond(metres,metresAA,vec2(.62,.39),.5);
      ${career?`// Retain the original stagger and 6 mm joint. Keep its integrated
      // width at a distance, with a slightly chipped return at either lip.
      if(vPaving.z>.5&&vPaving.z<1.5&&across>17.5&&closeStreetRange>0.){
       float close=1.-smoothstep(closeStreetRange,closeStreetRange*2.,length(vViewPosition));
       float coverage=min(1.,.009/max(.001,pixel));
       float chip=length(jointTilt)*(.68+.56*bond.y);
       bond.x=mix(bond.x,(1.58*bond.x+.63*chip)*coverage,close);
       bond.y*=1.+.49*close;
      }`:''}
      // Generated aprons encode 48 units per metre from the actual
      // carriageway. Explicit walkways use neutral 127, never a fake curb.
      float kerb=1.-smoothstep(8.,9.5,across);
      float joint=1.-smoothstep(.44,1.5,abs(across-9.));
      float edge=(.19*kerb-.31*joint)*(1.-smoothstep(.05,.22,pixel));
      return vec3(1.15,1.13,1.1)*(1.+edge+(.23*bond.y-.25*bond.x)*(1.-kerb));
     }
     if(vCorridorMaterial.x>17.5&&vCorridorMaterial.x<18.5){
      // Pale stone with authored staggered joints. A promenade-wide grid stays
      // continuous through the streamed segments and fades at distance.
      vec2 local=mat2(.958,.286,-.286,.958)*(metres-vec2(188.36,137.99));
      vec2 bond=stoneBond(local,fwidth(local),vec2(.51,.29),.5);
      vec3 tone=vec3(1.44,1.39,1.30);
      return tone*(1.0-.31*bond.x+.31*bond.y);
     }
     if(vCorridorMaterial.x<1.5){palette=vec3(1.72,1.49,1.20);tile=vec2(.94,.65);stagger=.5;}
     else if(vCorridorMaterial.x<2.5){palette=vec3(.70,.93,1.28);tile=vec2(.72,.48);stagger=.0;}
     else if(vCorridorMaterial.x<3.5){palette=vec3(1.33,1.26,1.09);tile=vec2(.48,.28);stagger=.5;}
     else if(vCorridorMaterial.x<4.5){palette=vec3(1.34,1.30,1.25);tile=vec2(.36,.36);stagger=.0;}
     else if(vCorridorMaterial.x<5.5){palette=vec3(1.32,1.05,.76);tile=vec2(.57,.46);stagger=.0;}
     else if(vCorridorMaterial.x<6.5){palette=vec3(1.59,1.27,1.02);tile=vec2(.76,.44);stagger=.5;}
     else if(vCorridorMaterial.x<7.5){palette=vec3(1.24,1.43,1.62);tile=vec2(1.09,.76);stagger=.0;}
     else if(vCorridorMaterial.x<8.5){palette=vec3(1.20,1.09,.99);tile=vec2(.29,.19);stagger=.5;}
     else if(vCorridorMaterial.x<9.5){palette=vec3(1.19,1.15,1.10);tile=vec2(.27,.19);stagger=.5;}
     else if(vCorridorMaterial.x<10.5){palette=vec3(1.28,1.26,1.18);tile=vec2(.43,.23);stagger=.5;}
     else if(vCorridorMaterial.x<13.5){palette=vec3(1.46,1.41,1.32);tile=vec2(.52,.32);stagger=.0;}
     else if(vCorridorMaterial.x<14.5){palette=vec3(1.39,1.29,1.14);tile=vec2(.31,.31);stagger=.0;}
     else if(vCorridorMaterial.x<15.5){palette=vec3(1.36,1.30,1.23);tile=vec2(.46,.30);stagger=.5;}
     else if(vCorridorMaterial.x<16.5){palette=vec3(1.25,1.19,1.09);tile=vec2(.39,.27);stagger=.5;}
     else return vec3(1.26,1.12,.93);
     vec2 bond=stoneBond(metres,metresAA,tile,stagger);
     // Durrësit's light/dark paver pattern is visible at a glance; fade it
     // before a single block falls below pixel size to avoid shimmer in Racing.
     float alternating=0.0;
     if(vCorridorMaterial.x>3.5&&vCorridorMaterial.x<4.5){
      vec2 block=floor(metres/(tile*2.0));
      alternating=(mod(block.x+block.y,2.0)-.5)*.30*
       (1.0-smoothstep(.14,.46,max(metresAA.x,metresAA.y)/tile.x));
     }
     // Original concentric paver motif inspired by the photographed retail
     // sidewalk. Never project it onto asphalt, buildings or grass.
     float medallion=0.0;
     if(vCorridorMaterial.x>13.5&&vCorridorMaterial.x<14.5){
      float radius=length(fract(metres*.59)-.5);
      float aa=clamp(max(metresAA.x,metresAA.y)*.59,.005,.4);
      float outer=1.0-smoothstep(.034,.034+aa,abs(radius-.31));
      float inner=1.0-smoothstep(.020,.020+aa,abs(radius-.225));
      medallion=(outer*.21+inner*.14)*(1.0-smoothstep(.08,.23,aa));
     }
     return palette*(1.0-.34*bond.x+.30*bond.y+alternating-medallion);`:`
     // Signed across-road coordinate is interpolated from the source ring.
     // Soft darker shoulders are surface weathering, not paint or lanes.
     float across=abs((vCorridorMaterial.y-127.0)/127.0);
     float shoulder=smoothstep(.76,1.0,across);
     // Drive material 22 is independent of stair treads in the path batch.
     // The two boulevard directions share a fixed metric herringbone grid.
     if(style>21.5&&style<22.5){
      vec3 bed=vec3(1.60,1.57,1.51)*(1.-.11*shoulder);
      if(pixel>.11)return bed;
      vec2 q=mat2(.838,.546,-.546,.838)*metres/.108;
      vec2 tile=floor(q),local=fract(q);
      float part=mod(tile.x-tile.y,4.);
      // Two horizontal cells, then two vertical cells. Their common
      // internal edge stays ungrouted across triangle and cell seams.
      vec2 brick=part<2.?vec2(local.x+part,local.y):vec2(local.y+3.-part,local.x);
      vec2 edge=min(brick,vec2(2.,1.)-brick)*.108;
      float joint=min(edge.x,edge.y);
      float aa=clamp(pixel,.001,.06);
      float mortar=1.-smoothstep(.001,.004+aa,joint);
      float bevel=1.-smoothstep(.001,.005+aa,abs(joint-.006));
      vec2 id=tile-(part<2.?vec2(part,0.):vec2(0.,3.-part));
      float grain=fract(dot(id,vec2(.1397,.6431)))-.5;
      float fade=1.-smoothstep(.018,.09,pixel);
      return bed*(1.+fade*(.21*grain-.38*mortar+.09*bevel));
     }
     vec3 tone;
     if(style>25.5){
      float grade=style>28.5?style-28.:style-25.;
      vec3 tint=style>28.5?vec3(1.034,1.019,.992):vec3(1.);
      if(grade<1.5)return tint*vec3(.85,.88,.925)*(1.-.10*shoulder);
      if(grade<2.5)return tint*vec3(.97,.99,1.)*(1.-.15*shoulder);
      // Dust and faded binder are anchored in world metres, so adjacent
      // segments continue through tile boundaries and daylight changes.
      float grain=urbanMottle(metres*3.7);
      return tint*vec3(1.15,1.09,1.025)*(.86+.29*grain-.25*shoulder);
     }
     if(style<.5)tone=vec3(1.);
     else if(style>24.5)tone=vec3(.92,.946,.975);
     else if(style>23.5)tone=vec3(1.11,1.07,1.02);
     else if(style>22.5)tone=vec3(1.034,1.019,.992);
     else if(vCorridorMaterial.x<1.5)tone=vec3(1.065,1.05,1.025);
     else if(vCorridorMaterial.x<2.5)tone=vec3(.950,.975,1.01);
     else if(vCorridorMaterial.x<3.5)tone=vec3(.96,.975,.99);
     else if(vCorridorMaterial.x<4.5)tone=vec3(1.025,1.035,1.07);
     else if(vCorridorMaterial.x<5.5)tone=vec3(1.065,1.024,.985);
     else if(vCorridorMaterial.x<6.5)tone=vec3(1.02,1.016,1.004);
     else if(vCorridorMaterial.x<7.5)tone=vec3(.965,.997,1.04);
     else if(vCorridorMaterial.x<8.5)tone=vec3(.975,.962,.941);
     else if(vCorridorMaterial.x<9.5)tone=vec3(.935,.948,.967);
     else if(vCorridorMaterial.x<10.5)tone=vec3(.985,1.002,1.022);
     else if(vCorridorMaterial.x<11.5)tone=vec3(1.024,1.019,1.009);
     else if(vCorridorMaterial.x<12.5)tone=vec3(1.40,1.34,1.23);
     else if(vCorridorMaterial.x<13.5)tone=vec3(1.07,1.059,1.040);
     else if(vCorridorMaterial.x<14.5)tone=vec3(.91,.94,.95);
     else if(vCorridorMaterial.x<15.5)tone=vec3(.969,.975,.98);
     else if(vCorridorMaterial.x<16.5)tone=vec3(.932,.962,.977);
     else {
      // Compacted Disha approach: pale mineral aggregate and softer dusty
      // edges, without lane paint or a new strip of elevated geometry.
      float fine=urbanMottle(metres*2.7);
      return vec3(1.58,1.37,1.105)*(1.0+.065*shoulder+.18*(fine-.5));
     }
     if(style>.5 && style<18.5)return tone*(1.-.18*shoulder);
     // Narrow, irregular gutter dust and occasional darker asphalt infill.
     // Restrict fine detail to the near field so it never resembles paint.
     float finish=1.-.18*shoulder;
     if(pixel<.31){
      float fine=urbanMottle(metres*4.6);
      float dust=smoothstep(.91,1.,across+.041*(fine-.5));
      vec2 uv=metres/vec2(8.7,6.4);
      vec2 key=fract(floor(uv)*vec2(.373,.739)+.153);
      vec2 delta=abs(fract(uv)-.29-.42*key);
      vec2 size=vec2(.123,.083)+.056*key;
      float d=max(delta.x-size.x,delta.y-size.y)+.014*(fine-.5);
      float repair=(1.-smoothstep(-.003,.007+pixel*.08,d))*step(.63,key.y)*step(vStreetBands,.5);
      finish+=(.20*dust-.135*repair+.095*(fine-.5))*(1.-smoothstep(.07,.31,pixel));
     }
     return tone*finish;`}
    }
    ${STREET_MOTTLE_GLSL}
    ${pavement?'':'/* asphalt-shoulder */'}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    // Keep the original fine relief. For tagged stone/concrete, damp the
    // baked asphalt fissures or old grid before laying the new joint pattern.
    float surfaceId=vCorridorMaterial.x;
    if(surfaceId>18.5&&surfaceId<22.5){
     float soften=surfaceId>19.5&&surfaceId<20.5 ? .075 : ${pavement?'.23':'.18'};
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuse,soften);
    }
    float weathering=urbanMottle(vUrbanSurface);
    ${pavement?`vec2 tilePoint=vPaving.z>.5 && vPaving.z<1.5 ? vec2(vPaving.x,vCorridorMaterial.y/48.-.352) : vUrbanSurface;
    bool untiled=(surfaceId>19.5&&surfaceId<20.5)||(surfaceId>25.5&&surfaceId<26.5)||(surfaceId>28.5&&surfaceId<29.5);
    vec2 pavementTilt;
    vec3 tone=tiranaPavingEdge(urbanCorridorTone(tilePoint),vPaving.xy,vPaving.z,vCorridorMaterial.y/48.,pavementTilt);
    // The curb scan is joint-free. Match its painted joint with opposing
    // slopes on the signed face UV, fading before the detail aliases.
    if(curbFace){
     float along=vPaving.x/.96;
     float signedCut=(fract(along+.5)-.5)*.96;
     float spread=clamp(fwidth(vPaving.x),.001,.16);
     float rim=1.-smoothstep(.006,.023+spread,abs(abs(signedCut)-.019));
     float footprint=max(spread,fwidth(vPaving.y));
     float fade=1.-smoothstep(.023,.11,footprint);
     pavementTilt.x-=.31*clamp(signedCut/max(.006,spread),-1.,1.)*rim*fade;
    }
    // The signed texture axis reverses on one sidewalk. The joint
    // pattern measures outwards from the kerb on both sides.
    float orientation=sign(dot(vec2(dFdx(tilePoint.y),dFdy(tilePoint.y)),
                               vec2(dFdx(vPaving.y),dFdy(vPaving.y))));
    bool slab=surfaceId<16.5&&vPaving.z<1.5;
    bool pavers=(surfaceId>26.5&&surfaceId<28.5)${ministry?'||abs(surfaceId-24.)<1.5':''};
    bool curb=surfaceId>30.5;
    bool attached=vPaving.z>.5&&vPaving.z<1.5;
    // Lateral runs outwards from the road on both sides. Mirror the
    // normal, but keep the joint on the original metric boundary.
    if(attached)pavementTilt.y*=orientation;
    if((curb&&!curbFace)||((slab||pavers)&&(!attached||vCorridorMaterial.y>17.5)))
     pavementTilt+=jointTilt*vec2(1.,orientation);
    vec2 delta=fwidth(vPaving.xy);
    float stonePolish=0.;
    if(slab||pavers||curb){
     // Preserve the real curb face height. The road-plane projection
     // collapses its vertical coordinate and would smear grain down it.
     float edge=attached&&vCorridorMaterial.y<17.5?abs(pavementTilt.x)*2.:stoneEdge;
     tone*=tiranaStoneFinish(vPaving.xy,max(delta.x,delta.y),edge,stonePolish);
    }
    #ifdef USE_MAP
      // Suppress the square grid baked into the original slab texture
      // beneath smaller stonework and remove it under untiled paths.
      // Restore the measured neutral face tone while retaining its genuine
      // joint-free scan grain. Other pavement palettes are unchanged.
      if(curbFace)diffuseColor.rgb*=vec3(1.28,1.40,1.55);
      float coverage=curbFace?.50:untiled?1.:(pavers||surfaceId>25.5)?.79:slab?.84:.39*step(.5,vPaving.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vec3(.315,.294,.267),coverage);
      /* close-street-face */
    #endif`:
    'vec3 tone=urbanCorridorTone(vUrbanSurface);'}
    ${reviewStreetFinish?`
    float durresWeight=durresRetailSurfaceWeight(vUrbanSurface,surfaceId);
    ${pavement?`// Only the original raised sidewalk, not crossing slabs or curbs.
    durresWeight*=step(.5,vPaving.z)*(1.-step(1.5,vPaving.z));
    tone*=mix(vec3(1.),vec3(.80,.91,1.03),durresWeight);`:
    `tone*=mix(vec3(1.),vec3(1.24,1.20,1.12),durresWeight);`}
    `:''}
    ${treeRim?`vec2 uvBrickEdge=vec2(abs(fract(vTreeBrickUv.x+.5)-.5),min(vTreeBrickUv.y,1.-vTreeBrickUv.y));
     vec2 f=max(fwidth(vTreeBrickUv),vec2(.001));
     vec2 sideJoint=1.-smoothstep(vec2(.013,.018),vec2(.019,.027)+f,uvBrickEdge);
     tone*=1.-.16*max(sideJoint.x,sideJoint.y)*(1.-smoothstep(.13,.42,max(f.x,f.y)));`:''}
    diffuseColor.rgb*=(1.0+urbanWear*(weathering-.60))*tone;
    ${scan?`
    if(asphaltPathWeight>0.){
     // Neutral luminance modulation preserves the established path palette.
     // Mean of the exact existing 1K asphalt colour scan, in linear space.
     vec3 scanColor=textureGrad(pathAsphaltMap,asphaltPathUv,asphaltPathDx*asphaltPathFlip,asphaltPathDy*asphaltPathFlip).rgb;
     float grain=dot(scanColor,vec3(.2126,.7152,.0722))/.10995;
     diffuseColor.rgb*=mix(1.,clamp(grain,.48,1.62),asphaltPathWeight*.72);
    }`:''}`);
  if(pavement){
   // The licensed scan is a staggered paver atlas. The original curb UV
   // metre scale can sample a mirrored, inset joint-free part of one tile
   // rather than reprinting horizontal slab joints across the cast face.
   // Match every PBR channel, including tangent normal signs at mirror turns.
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <map_fragment>',`
     bool curbFace=vCorridorMaterial.x>30.5;
     vec2 curbFlip=vec2(1.),curbSampleUv=vec2(0.);
     if(curbFace){
      vec2 curbCycle=mod(vPaving.xy/vec2(.90,.39),2.);
      curbFlip=1.-2.*step(vec2(1.),curbCycle);
      curbSampleUv=vec2(.515,.85)+vec2(.30,.13)*(1.-abs(curbCycle-1.));
     }
     ${scan?`
     float asphaltPathWeight=0.;
     vec2 asphaltPathRaw=vUrbanSurface/${ASPHALT_REPEAT_METRES.toFixed(1)};
     vec2 asphaltPathDx=dFdx(asphaltPathRaw),asphaltPathDy=dFdy(asphaltPathRaw);
     vec2 asphaltPathCycle=mod(asphaltPathRaw,2.);
     vec2 asphaltPathFlip=1.-2.*step(vec2(1.),asphaltPathCycle);
     vec2 asphaltPathUv=1.-abs(asphaltPathCycle-1.);
     float asphaltPathFoot=max(length(asphaltPathDx),length(asphaltPathDy))*${ASPHALT_REPEAT_METRES.toFixed(1)};
     #if defined(USE_MAP) && defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_ROUGHNESSMAP)
       // Style 26 = authored asphalt walk surface, not verge, curb or slab.
       if(pathAsphaltReady>.5 && abs(vCorridorMaterial.x-26.)<.5)
        asphaltPathWeight=1.-smoothstep(.016,.095,asphaltPathFoot);
     #endif
     vec3 asphaltPathQ0=-dFdx(vViewPosition),asphaltPathQ1=-dFdy(vViewPosition);
     `:''}
     ${T.ShaderChunk.map_fragment.replaceAll('vMapUv','(curbFace?curbSampleUv:vMapUv)')}
    `)
    .replace('#include <normal_fragment_maps>',`vec3 pavementUp=normal;
    ${T.ShaderChunk.normal_fragment_maps
      .replaceAll('vNormalMapUv','(curbFace?curbSampleUv:vNormalMapUv)')
      .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale*(curbFace?curbFlip:vec2(1.));')}
    #ifdef USE_NORMALMAP_TANGENTSPACE
     if(slab||pavers||untiled||surfaceId>25.5)normal=mix(normal,pavementUp,curbFace?.45:untiled?1.:.74);
     /* close-street-walk-normal */
     normal=normalize(normal+tbn*vec3(pavementTilt,0.));
    ${scan?`
     if(asphaltPathWeight>0.){
      // Construct a tangent frame from the original world-metre axes,
      // not from the paving tile axes, which may be mirrored per strip.
      vec3 q1perp=cross(asphaltPathQ1,normal),q0perp=cross(normal,asphaltPathQ0);
      vec3 U=q1perp*asphaltPathDx.x+q0perp*asphaltPathDy.x;
      vec3 V=q1perp*asphaltPathDx.y+q0perp*asphaltPathDy.y;
      float basis=max(dot(U,U),dot(V,V));
      if(basis>1e-12){
       vec3 scannedN=textureGrad(pathAsphaltNormal,asphaltPathUv,asphaltPathDx*asphaltPathFlip,asphaltPathDy*asphaltPathFlip).rgb*2.-1.;
       vec2 slope=scannedN.xy*asphaltPathFlip*${URBAN_ASPHALT.normalStrength.toFixed(2)}*asphaltPathWeight;
       normal=normalize(normal+(U*slope.x+V*slope.y)*inversesqrt(basis));
      }
     }`:''}
    #endif`).replace('#include <roughnessmap_fragment>',`${T.ShaderChunk.roughnessmap_fragment.replaceAll('vRoughnessMapUv','(curbFace?curbSampleUv:vRoughnessMapUv)')}
    if(untiled)roughnessFactor=roughness;
    else if(slab||pavers||curb)
     roughnessFactor=mix(roughnessFactor,roughness,.76)*(1.-.24*stonePolish);
    ${scan?`
    if(asphaltPathWeight>0.){
     float scannedR=textureGrad(pathAsphaltRough,asphaltPathUv,asphaltPathDx*asphaltPathFlip,asphaltPathDy*asphaltPathFlip).g;
     roughnessFactor=clamp(roughnessFactor+(scannedR-.77032)*.45*asphaltPathWeight,0.,1.);
    }`:''}`);
  }else{
   shader.fragmentShader=shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 asphaltTilt;
    vec2 trafficWear=tiranaAsphaltWear(vUrbanSurface,vCorridorMaterial.y/127.-1.,vStreetBands,asphaltTilt);
    // The source-selected concrete and compacted palettes previously
    // inherited the repeating asphalt crack in all three scan channels.
    // Mineral finishes reuse the existing world-metre weathering field.
    float driveStyle=vCorridorMaterial.x;
    bool concreteRoad=abs(driveStyle-12.)<.5||abs(driveStyle-19.)<.5;
    bool compactedRoad=abs(driveStyle-17.)<.5||abs(driveStyle-20.)<.5;
    vec2 foot=fwidth(vUrbanSurface);
    ${repair?careerRepairGLSL:''}
    if(concreteRoad||compactedRoad){
     float metresPerPixel=max(foot.x,foot.y);
     float detail=1.-smoothstep(.006,.032,metresPerPixel);
     vec2 grainPoints=mat2(.93,.367,-.367,.93)*vUrbanSurface;
     float grit=0.;
     // World-space chips use two different projections and are filtered
     // before a chip becomes subpixel; no new texture or repeating fissure.
     if(detail>0.){
      vec2 base=grainPoints*(concreteRoad?43.:25.);
      vec2 cell=floor(base);
      // Mix both integer coordinates before selecting intensity, size
      // and offset. A linear hash yields obvious diagonal pore lines.
      vec3 h=fract(cell.xyx*vec3(.1031,.1030,.0973));
      h+=dot(h,h.yzx+33.33);
      vec3 key=fract((h.xxy+h.yzz)*h.zyx);
      vec2 offset=((fract(base)-.5)-(key.xy-.5)*.56)*vec2(1.,.83+key.x*.48);
      float width=clamp(metresPerPixel*(concreteRoad?43.:25.),.012,.12);
      float chip=.038+.092*key.y;
      float grain=1.-smoothstep(chip*.62,chip+width,length(offset));
      grit=grain*(key.x-.41)*step(concreteRoad?.56:.32,key.z)*detail;
     }
     float washed=urbanMottle(grainPoints*(concreteRoad?1.35:3.4))-.5;
     float richness=concreteRoad?1.+.28*washed+.62*grit:1.+.37*washed+1.10*grit;
     vec3 bed=concreteRoad?vec3(.355,.365,.357):vec3(.216,.188,.154);
     diffuseColor.rgb=diffuse*bed*richness;
     trafficWear=vec2(1.);
    }
    float finishGrade=vCorridorMaterial.x-(vCorridorMaterial.x>28.5?28.:25.);
    float blend=0.;
    if(finishGrade>.5){
     blend=finishGrade<1.5?.72:finishGrade<2.5?.24:0.;
     #ifdef USE_MAP
      // Dampen the recurring baked fissure on the smoother surfaces.
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vec3(.34,.33,.32),blend);
     #endif
     trafficWear=mix(trafficWear,vec2(1.),blend*.72);
     trafficWear.y*=finishGrade<1.5?.91:finishGrade<2.5?.97:1.03;
    }
    diffuseColor.rgb*=trafficWear.x;`)
   .replace('#include <normal_fragment_maps>',`vec3 asphaltUp=normal;
    #include <normal_fragment_maps>
    if(concreteRoad||compactedRoad)normal=asphaltUp;
    else if(blend>0.)normal=normalize(mix(normal,asphaltUp,blend*.65));`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor*=trafficWear.y;
    ${careerDetail?`
    // Reuse the mottling of this exact road tile, avoiding another noise
    // lookup. The lamp sheen breaks up over coarse, better-drained areas.
    if(!concreteRoad&&!compactedRoad){
      float waterDepth=clamp((${URBAN_ASPHALT.roughness.toFixed(3)}-roughness)/${ROAD_FILM_DELTA.toFixed(5)},0.,1.);
      float drainage=smoothstep(.27,.71,weathering);
      roughnessFactor*=1.+waterDepth*mix(-.13,.22,drainage);
    }`:''}
    if(vStreetBands>.5)roughnessFactor=max(roughnessFactor,roughness*.74);
    // Keep the base roughness driven by CinematicAtmosphere, not the
    // asphalt scan's fissures, for known non-asphalt drive surfaces.
    if(concreteRoad||compactedRoad)
     roughnessFactor=roughness*(concreteRoad?.92:1.);`);
   shader.fragmentShader=warpAsphaltUV(shader.fragmentShader,T.ShaderChunk,'vUrbanSurface','vStreetBands')
    .replace('#include <shadowmap_pars_fragment>',`$&
      #ifdef TIRANA_BINDER
       #include <shadowmask_pars_fragment>
      #endif`)
    .replace('#include <lights_physical_fragment>',`
      #ifdef TIRANA_BINDER
       // Existing roofs and shelters cast into the scene shadow map. Use
       // it only on a wet gutter or a sealed joint, after the close scan.
       float rainFilm=clamp((${URBAN_ASPHALT.roughness.toFixed(3)}-roughness)/${ROAD_FILM_DELTA.toFixed(5)},0.,1.);
       if(rainFilm>0. && tiranaRunoff>0. && !concreteRoad && !compactedRoad){
         float runoff=rainFilm*min(1.,tiranaRunoff)*getShadowMask();
         diffuseColor.rgb*=1.-.15*runoff;
         roughnessFactor*=1.-.23*runoff;
       }
      #endif
      #include <lights_physical_fragment>`);
   exposure?.bind(shader);
  }
  if(closeRange&&!treeRim)applyCloseStreetScan(shader,renderer,pavement,closeRange);
 };
 material.customProgramCacheKey=()=> `tirana-shared-street-weathering-${exposure?'exposure-':''}${pavement?'v20-curb-relief':'v18'}-${pavement?'pavement':'asphalt'}-${Number(reviewStreetFinish)}-${Number(treeRim)}${pavement&&!treeRim&&pathScan?'-shared-asphalt-path-v1':''}${closeRange?(pavement?'-close-scan-v2':'-close-scan-v3'):''}${pavement?'-kerb-foot-v1-coping-v1':''}${careerDetail?'-career-v1':''}`;
}

/** One surface owner for the complete city. Cheap asphalt reaches the horizon;
 * clipped pavements stream nearby within a CPU time budget. */
export class UrbanRoadCells {
 readonly group=new T.Group();
 private materials:EnvironmentMaterials;
 private cells:Map<string,Cell>;
 private readonly bends=staticRoadBends(WORLD.roads);
 private visible=new Set<Cell>();private cache=new Set<Cell>();
 private districts:District[]=[];private districtJobs=new CellWorkQueue();
 private districtCache=new Set<District>();private selectedDistricts=new Set<District>();
 private tick=0;private last=-Infinity;private dead=false;
 private viewer={x:Infinity,z:Infinity};private battery?:boolean;
 private reviewedBridgePaving:ReturnType<typeof reviewedBridgePavingFor>;
 private jobs=new CellWorkQueue();
 private treeSoil?:SidewalkTreeSoil;
 pavingPanels?:PanelGrid;
 enableTreeSoil(layer:SidewalkTreeSoil){
  this.treeSoil=layer;
  layer.setRimMaterial(()=>{
   const m=this.pavement.clone();
   // The same projected UV, donor style and PBR maps as the surrounding walk.
   this.materials.apply(m,'concrete_pavement');
   applyStreetWeathering(m,.22,true,this.reviewStreetFinish,true);
   m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;
   return m;
  });
 }
 private roadTurns=0;
 private slopes?:CrossingSlopes;
 private opening?:{district:District;mesh:T.Mesh};
 streetView?:{streamRoad(mesh:T.Mesh):Generator<void,void>};
 private readonly pathAsphaltScan=createPathAsphaltScan();
 private readonly closeRange={value:0};
 setSurfaceDetail(preset:'battery'|'balanced'|'high'){
  if(!this.dead)this.closeRange.value=closeStreetRange(preset);
 }
 readonly exposure=new RoadExposure();
 private covers?:StreetCovers;
 private asphalt=new T.MeshStandardMaterial({color:0x777b78,roughness:URBAN_ASPHALT.roughness,metalness:URBAN_ASPHALT.metalness});
 get aerialLightingSurface(){return this.asphalt;}
 private pavement=new T.MeshStandardMaterial({color:0xb5afa3,roughness:.92});
 constructor(loadTextures=true,private readonly reviewStreetFinish=false,
   private readonly plazaContact?:ReturnType<typeof squarePathContact>,private readonly careerDetail=false){
  this.reviewedBridgePaving=reviewedBridgePavingFor(WORLD.roads,reviewStreetFinish);
  this.materials=new EnvironmentMaterials(loadTextures, true);this.materials.apply(this.pavement,'concrete_pavement');this.asphalt.userData.environmentSurface=true;
  this.asphalt.userData.environmentRoad=true;this.asphalt.normalScale.setScalar(URBAN_ASPHALT.normalStrength);
  const range=loadTextures&&reviewStreetFinish?this.closeRange:undefined;
  applyStreetWeathering(this.asphalt,.31,false,reviewStreetFinish,false,undefined,range,range?this.exposure:undefined,careerDetail);
  applyStreetWeathering(this.pavement,.22,true,reviewStreetFinish,false,loadTextures?this.pathAsphaltScan:undefined,range,undefined,careerDetail);
  this.cells=splitRoadCells(WORLD.roads,240,this.bends);this.group.name='Tirana:streamed-road-cells';
  // Index source records only. Tessellating every road in the region here used
  // hundreds of MB before the loading UI could paint on a phone.
  const districts=new Map<string,District>();
  if(careerDetail)this.covers=new StreetCovers(this.group);
  for(const r of WORLD.roads){
   if(r.tunnel||!Number.isFinite(r.w)||r.w<=0)continue;
   const key=districtKey(r);
   if(!districts.has(key))districts.set(key,{key,roads:[],used:0,bounds:[Infinity,Infinity,-Infinity,-Infinity]});
   const d=districts.get(key)!;
   const margin=r.w/2+.06;d.roads.push(r);
   d.bounds[0]=Math.min(d.bounds[0],r.a[0]-margin,r.b[0]-margin);d.bounds[1]=Math.min(d.bounds[1],r.a[1]-margin,r.b[1]-margin);
   d.bounds[2]=Math.max(d.bounds[2],r.a[0]+margin,r.b[0]+margin);d.bounds[3]=Math.max(d.bounds[3],r.a[1]+margin,r.b[1]+margin);
  }
  this.districts=[...districts.values()];
  this.group.userData={ready:false,pendingDistricts:0,loadedDistricts:0,radius:SURFACE_RADIUS};
  if(loadTextures)this.materials.bindAsphalt((key,texture,_index,loaded)=>{
   this.asphalt[key]=texture;
   if(loaded)settlePathAsphaltScan(this.pathAsphaltScan,key,texture);
  });
 }
 private driveStyle(r:Road,style:number){
  const finish=asphaltFinish(r,style,this.reviewStreetFinish),bands=streetWearBands(r,style);
  if(this.careerDetail&&finish===27&&bands===2&&ministryCarriageway(r))return finish+32*bands+GUTTER;
  return finish+32*bands+(this.careerDetail&&careerRepairEligible(r,finish,bands)?REPAIR:0);
 }
 private surfaceMesh(positions:number[],walk:boolean,styles:number[],indices?:number[]){
  const g=new T.BufferGeometry(),uv=new Float32Array(positions.length/3*2);
  const metres=walk?PAVEMENT_REPEAT_METRES:ASPHALT_REPEAT_METRES;
  for(let i=0;i<positions.length/3;i++){uv[i*2]=positions[i*3]/metres;uv[i*2+1]=positions[i*3+2]/metres;}
  if(this.careerDetail&&!walk){
   const repair=new Uint8Array(styles.length/2);
   for(let i=0;i<repair.length;i++)repair[i]=styles[2*i]>>8;
   g.setAttribute('careerRepair',new T.BufferAttribute(repair,1));
  }
  g.setAttribute('corridorMaterial',new T.Uint8BufferAttribute(styles,2));
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));
  if(indices){
   g.setIndex(indices);
   // Indexed flat strips have exactly one up normal. Normalized bytes
   // represent (0,1,0) exactly, before the terrain shader tilts it. Keep
   // full float normals for non-indexed, already draped hillside faces.
   const normals=this.careerDetail?new Uint8Array(positions.length):new Float32Array(positions.length);
   const up=this.careerDetail?255:1;
   for(let i=1;i<normals.length;i+=3)normals[i]=up;
   g.setAttribute('normal',new T.BufferAttribute(normals,3,this.careerDetail));
  }else g.computeVertexNormals();
  g.computeBoundingSphere();
  const mesh=new T.Mesh(g,walk?this.pavement:this.asphalt);mesh.receiveShadow=true;return mesh;
 }
 private *publishSurface(root:T.Group,positions:number[],walk:boolean,styles:number[],indices?:number[]){
  const mesh=this.surfaceMesh(positions,walk,styles,indices);
  if(walk)yield* publishWalkReliefMesh(root,mesh,.071,SQUARE_CONTACT_PATH_Y);
  else root.add(mesh);
  if(this.careerDetail&&this.streetView&&indices)yield* this.streetView.streamRoad(mesh);
 }
 private *appendSurface(root:T.Group,positions:number[],walk:boolean,a:number[],b:number[],c:number[],offset:number,styles:number[],style:number,lateral?:{x:number;z:number;bias:number}):Generator<void,void>{
  const pending=[{a,b,c,depth:0}];
  while(pending.length){
   const triangle=pending.pop()!,{a,b,c,depth}=triangle;
   // Traverse the first three subdivision levels ourselves, in the same
   // depth-first order as appendGroundTriangle. Its remaining depth is at most
   // three, so even one long hillside road releases the main thread regularly.
   if(depth<3&&[a,b,c].some(p=>urbanDistance(p[0],p[1])>0)&&Math.max(Math.hypot(a[0]-b[0],a[1]-b[1]),Math.hypot(b[0]-c[0],b[1]-c[1]),Math.hypot(c[0]-a[0],c[1]-a[1]))>12){
    const ab=[(a[0]+b[0])/2,(a[1]+b[1])/2],bc=[(b[0]+c[0])/2,(b[1]+c[1])/2],ca=[(c[0]+a[0])/2,(c[1]+a[1])/2];
    pending.push({a:ab,b:bc,c:ca,depth:depth+1},{a:ca,b:bc,c,depth:depth+1},{a:ab,b,c:bc,depth:depth+1},{a,b:ab,c:ca,depth:depth+1});
    continue;
   }
   if(positions.length>SURFACE_FLOATS-TRIANGLE_CHUNK_FLOATS){yield* this.publishSurface(root,positions,walk,styles);positions.length=0;styles.length=0;yield;}
   const before=positions.length/3;appendGroundTriangle(positions,a,b,c,offset,depth);
   for(let j=before;j<positions.length/3;j++){
    const edge=lateral?Math.max(-1,Math.min(1,positions[j*3]*lateral.x+positions[j*3+2]*lateral.z+lateral.bias)):0;
    styles.push(style,Math.round(127+edge*127));
   }
   if(depth>0)yield;
  }
 }
 // A dense district can spend several streaming turns just partitioning
 // its roads. Use the existing 240 m index for the first small asphalt
 // batch, even when the road under the camera is last in the source.
 private openingRoads(d:District,viewer:{x:number;z:number}){
  if(d.roads.length<=512||distanceToBounds(viewer,d.bounds)>45||urbanDistance(viewer.x,viewer.z)>0)return;
  const cell=this.cells.get(`${Math.floor(viewer.x/240)}:${Math.floor(viewer.z/240)}`);
  if(!cell)return;
  const candidates:{road:Road;distance:number}[]=[];
  for(const road of cell.roads){
   if(road.walk||road.tunnel)continue;
   const {a,b}=road;
   const dx=b[0]-a[0],dz=b[1]-a[1];
   const t=Math.min(1,Math.max(0,((viewer.x-a[0])*dx+(viewer.z-a[1])*dz)/(dx*dx+dz*dz||1)));
   const distance=(a[0]+dx*t-viewer.x)**2+(a[1]+dz*t-viewer.z)**2;
   if(distance>45**2||districtKey(road)!==d.key)continue;
   candidates.push({road,distance});
  }
  candidates.sort((a,b)=>a.distance-b.distance);
  const batch=flatBatch();
  for(const {road} of candidates.slice(0,16)){
   const ring=roadRing(road,road.w,.06,this.bends),r=reviewedSurface(road);
   if(!ring||ring.some(p=>urbanDistance(p[0],p[1])>0))continue;
   const style=streetSurfaceStyle(r);
   // The full batch may overlap while the district finishes streaming.
   // Keep this temporary layer below the final asphalt.
   appendStreetStrip(batch,ring,r.w,r.bridge?.15:.08,this.driveStyle(r,style),streetProjection(r,style));
  }
  if(batch.positions.length)return this.surfaceMesh(batch.positions,false,batch.styles,batch.indices);
 }
 private releaseOpening(){
  const mesh=this.opening?.mesh;
  if(!mesh)return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
  this.opening=undefined;
 }
 private *buildDistrict(d:District):Generator<void,void>{
  const covers:{x:number;z:number;yaw:number}[]=[];
  const root=new T.Group();root.name=`Complete road surfaces ${d.key}`;
  // White edge lines arrive before the road stream. Partition only the
  // viewer's nearest blocks, freezing the anchor for this job. Keep the
  // original array and every segment intact, including out-of-cell ends.
  const viewer=this.viewer;
  let roads=d.roads,priority=0;
  try{
   if(roads.length>32&&distanceToBounds(viewer,d.bounds)<100){
    const near:Road[]=[],next:Road[]=[],rest:Road[]=[];
    for(let i=0;i<roads.length;i++){
     const road=roads[i],{a,b}=road;
     const dx=Math.max(Math.min(a[0],b[0])-viewer.x,0,viewer.x-Math.max(a[0],b[0]));
     const dz=Math.max(Math.min(a[1],b[1])-viewer.z,0,viewer.z-Math.max(a[1],b[1]));
     const d2=dx*dx+dz*dz;
     if(d2<45*45&&!road.walk)near.push(road);
     else if(d2<135*135)next.push(road);
     else rest.push(road);
     if(i%512===511)yield;
    }
    roads=near.concat(next,rest);
    priority=Math.min(16,near.length);
   }
   // Separate visual ownership only: the original district and paving-cell
   // source arrays still retain both records for all other consumers.
   const redundantPath=reviewedAreaPathDuplicate(d.roads,this.bends);
   if(redundantPath)roads=roads.filter(r=>r!==redundantPath);
   const ground=yield* groundFootprints();
   const cuts=yield* junctionCutSteps(d.roads,this.bends,([x,z])=>urbanDistance(x,z)===0);
   for(let start=0;start<roads.length;start+=256){
    const drive:number[]=[],walk:number[]=[],driveStyles:number[]=[],walkStyles:number[]=[];
    const road=flatBatch(),path=flatBatch();
    let first:T.Mesh|undefined;
    const owner=this;
    function* publish(batch:ReturnType<typeof flatBatch>,footway:boolean){
     if(!batch.positions.length)return;
     if(first&&!footway){first.removeFromParent();first.geometry.dispose();first=undefined;}
     yield* owner.publishSurface(root,batch.positions,footway,batch.styles,batch.indices);
     batch.positions.length=batch.styles.length=batch.indices.length=0;
    };
    for(let index=start;index<Math.min(start+256,roads.length);index++){
     const record=roads[index],ring=roadRing(record,record.w,.06,this.bends);
     const r=reviewedSurface(record),style=streetSurfaceStyle(r);
     if(ring){const positions=r.walk?walk:drive;
      const y=this.plazaContact?.(r,ring)?SQUARE_CONTACT_PATH_Y:r.bridge?.16:r.walk?.071:ROAD_LEVEL;
      const lateral=r.walk&&style===20?pathAggregate(r):streetProjection(r,style);
      const finish=r.walk?pavementFinish(r,style):this.driveStyle(r,style);
      const packedStyle=this.careerDetail&&r.walk?ministryPaving(r,finish,false):finish;
      const pieces=y!==SQUARE_CONTACT_PATH_Y?this.plazaContact?.split(r,[ring]):undefined;
      if(pieces){
       for(const piece of pieces){
        const geometry=drapeGeometry(surfaceGeometry(piece.polygon,piece.inside?SQUARE_CONTACT_PATH_Y:y),PAVEMENT_REPEAT_METRES);
        if(piece.inside)refineSurface(geometry,WALK_RELIEF_DIRECT_SPAN);
        const p=geometry.getAttribute('position'),tri=geometry.index;
        const offset=path.positions.length/3;
        for(let j=0;j<p.count;j++){
         const x=p.getX(j),z=p.getZ(j);
         path.positions.push(x,p.getY(j),z);
         const edge=lateral?Math.max(-1,Math.min(1,x*lateral.x+z*lateral.z+lateral.bias)):0;
         path.styles.push(packedStyle,Math.round(127+edge*127));
        }
        for(let j=0;j<(tri?.count??p.count);j++)path.indices.push(offset+(tri?tri.getX(j):j));
        geometry.dispose();
        if(path.positions.length>=4096*3){yield* publish(path,true);yield;}
       }
      }else if(ring.every(p=>urbanDistance(p[0],p[1])===0)){
       const batch=r.walk?path:road;
       const firstIndex=batch.indices.length;
       appendStreetStrip(batch,ring,record.w,y,packedStyle,lateral,r.walk&&y===.071?30:undefined);
       const junction=record.bridge&&record.walk?this.reviewedBridgePaving(record):cuts.get(record);
       const edges=carriagewayEdgeCuts(record,ring,ground);
       const masks=edges&&junction?junction.concat(edges):edges??junction;
       if(masks){
        cutJunctionStrip(batch,firstIndex,masks,y,packedStyle,lateral);
        compactStreetIndices(batch,firstIndex);
       }
       // Apply the spatial gates to every eligible long asphalt strip. An
       // ordinal sample of the entire city (including paths) starved some
       // districts, even where multiple roads could safely support a lid.
       if(this.covers && (packedStyle&(REPAIR|GUTTER)) && y===ROAD_LEVEL){
        const cover=fittedCover(record,batch,firstIndex);
        // Reviewed segments can include a crossing at an endpoint. Test
        // only the actual lid footprint inside the clipped carriageway.
        if(cover&&(!(packedStyle&GUTTER)||!coversCrossing([cover.x-.5,cover.z],[cover.x+.5,cover.z],1,.15)))
         covers.push(cover);
       }
       // Flush the district's indexed batch before another strip.
       if(batch.positions.length>=4096*3){yield* publish(batch,!!r.walk);yield;}
      }else for(let i=1;i<ring.length-1;i++){
       const [a,b,c]=[ring[0],ring[i],ring[i+1]],face=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0?[a,c,b]:[a,b,c];
       yield* this.appendSurface(root,positions,!!r.walk,face[0],face[1],face[2],y,r.walk?walkStyles:driveStyles,packedStyle,lateral);
      }
     }
     // Publish the first short batch while the rest is tessellating.
     // Never duplicate draped hillside chunks or retain an extra draw.
     if(index+1===priority&&road.positions.length&&!root.children.length){
      first=this.surfaceMesh(road.positions,false,road.styles,road.indices);
      root.add(first);this.group.add(root);
     }
     if((index-start)%8===7)yield;
    }
    yield* publish(road,false);yield* publish(path,true);
    if(drive.length)root.add(this.surfaceMesh(drive,false,driveStyles));
    if(walk.length)yield* this.publishSurface(root,walk,true,walkStyles);
    if(priority&&!root.parent)this.group.add(root);
    yield;
   }
   this.covers?.add(root,covers);
   d.root=root;root.visible=this.selectedDistricts.has(d);if(!root.parent)this.group.add(root);this.districtCache.add(d);this.trimDistrictCache();
  }finally{if(d.root!==root)this.releaseDistrictRoot(root);}
 }
 private selectDistricts(viewer:{x:number;z:number}){
  const home=`${Math.floor(viewer.x/960)}:${Math.floor(viewer.z/960)}`;
  const selected=this.districts.filter(d=>distanceToBounds(viewer,d.bounds)<=SURFACE_RADIUS)
   .sort((a,b)=>Number(b.key===home)-Number(a.key===home)||distanceToBounds(viewer,a.bounds)-distanceToBounds(viewer,b.bounds));
  this.selectedDistricts=new Set(selected);for(const d of selected)d.used=this.tick;
  // Other layers may have spent the frame's entire streaming allowance.
  // Refresh on entry even when the same in-flight district job survives
  // a move from the lobby to a different part of that district.
  this.releaseOpening();
  const district=selected[0];
  if(district&&!district.root){
   const mesh=this.openingRoads(district,viewer);
   if(mesh){
    mesh.name='Opening road surface';
    this.group.add(mesh);
    this.opening={district,mesh};
   }
  }
  this.districtJobs.sync(selected.filter(d=>!d.root).map(d=>({key:d.key,create:()=>this.buildDistrict(d)})));
  for(const d of this.districtCache){
   const root=d.root!,visible=this.selectedDistricts.has(d);
   if(root.visible!==visible){
    root.visible=visible;
    this.covers?.visibilityChanged(root);
   }
   if(!visible&&distanceToBounds(viewer,d.bounds)>RETAIN_RADIUS)this.releaseDistrict(d);
  }
  this.trimDistrictCache();
 }
 private trimDistrictCache(){
  const stale=[...this.districtCache].filter(d=>!this.selectedDistricts.has(d)).sort((a,b)=>a.used-b.used);
  while(this.districtCache.size>DISTRICT_CACHE&&stale.length)this.releaseDistrict(stale.shift()!);
 }
 private releaseDistrictRoot(root:T.Group){this.covers?.remove(root);root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});root.clear();root.removeFromParent();}
 private releaseDistrict(d:District){if(d.root)this.releaseDistrictRoot(d.root);d.root=undefined;this.districtCache.delete(d);}
 private *buildRoad(cell:Cell):Generator<void,void>{
  const root=new T.Group();root.name=`Pavement detail ${cell.key}`;
  cell.root=root;this.group.add(root);this.cache.add(cell);root.visible=this.visible.has(cell);
 }
 // Visible geometry for the shared presentation-height sampler. Only
 // corridorMaterial profile 1 (codes 32–63) is an attached sidewalk top.
 raisedPavingAt(x:number,z:number):T.BufferGeometry|undefined {
  const cell=this.cells.get(`${Math.floor(x/240)}:${Math.floor(z/240)}`);
  if(cell?.root?.visible && cell.paving?.visible && cell.paving.geometry.hasAttribute('position'))return cell.paving.geometry;
 }
 private *buildPaving(cell:Cell):Generator<void,void>{
  const parts:T.BufferGeometry[]=[];
  const soil=this.treeSoil?.collector(cell.key);
  try{
   prepareRoadSurfaceIndex();
   const sides=new CurbBatch(cell.bounds,PAVEMENT_REPEAT_METRES,
    this.slopes??=new CrossingSlopes(WORLD.roads,streetDetailsFor().decals));
   const footings=footingsForCell(this.pavingPanels,cell.bounds);
   for(const item of pavingCell(cell,this.bends,footings)){
    if(!item){yield;continue;}
    const {r,polygon:cleared,base,projection,right,raised}=item;
    const frame=this.careerDetail&&raised&&item.frame?abdiPavingAxis(r,item.frame):item.frame;
    const whollyInside=!raised&&cleared.every(ring=>this.plazaContact?.(r,ring));
    const pieces=(!raised&&!whollyInside?this.plazaContact?.split(r,cleared):undefined)
      ?? [{polygon:cleared,inside:whollyInside}];
    for(const {polygon,inside} of pieces){
     const level=inside?SQUARE_CONTACT_PATH_DETAIL_Y:raised?SIDEWALK_HEIGHT:PATH_LEVEL;
     const geometry=drapeGeometry(surfaceGeometry(polygon,level,PAVEMENT_REPEAT_METRES),PAVEMENT_REPEAT_METRES);
     parts.push(geometry); // cancelled jobs release in-progress visual geometry
     if(polygon[0].every(p=>urbanDistance(p[0],p[1])===0)){
      if(r.walk&&!raised){
       geometry.computeBoundingBox();const {min,max}=geometry.boundingBox!;
       if(Math.max(max.x-min.x,max.z-min.z)>WALK_RELIEF_DIRECT_SPAN)samplePaving(geometry,PAVEMENT_REPEAT_METRES);
       yield* alignWalkReliefSteps(geometry,PATH_LEVEL,SQUARE_CONTACT_PATH_DETAIL_Y);
      }else samplePaving(geometry,PAVEMENT_REPEAT_METRES);
     }
     if(raised&&projection)sides.add(geometry,r.w,projection,frame);
     const pos=geometry.getAttribute('position'),styles=new Uint8Array(pos.count*2);
     const finish=pavementFinish(r,base,right),grass=finish===29&&grassMedian(r,right);
     const style=this.careerDetail?ministryPaving(r,finish,raised):finish;
     const aggregate=r.walk&&style===20?pathAggregate(r):undefined;
     for(let v=0;v<pos.count;v++){
      styles[2*v]=style;
      let encoded=127+127*(aggregate?.bias??0);
      if(projection){
       const u=pos.getX(v)*projection.x+pos.getZ(v)*projection.z+projection.bias;
       encoded=r.walk?127+127*u:Math.min(127,24*r.w*(Math.abs(u)-1));
      }
      styles[2*v+1]=grass?255:Math.round(Math.max(0,Math.min(254,encoded)));
     }
     if(frame)alignPavement(frame,projection,pos,geometry.getAttribute('uv'),styles,PAVEMENT_REPEAT_METRES);
     geometry.setAttribute('corridorMaterial',new T.BufferAttribute(styles,2));
     if(soil&&isTreeSoilPavement(r,raised,style,grass,right)){
      const ring=polygon[0],bounds=[Infinity,Infinity,-Infinity,-Infinity];
      for(const [x,z] of ring){
       bounds[0]=Math.min(x,bounds[0]);bounds[1]=Math.min(z,bounds[1]);
       bounds[2]=Math.max(x,bounds[2]);bounds[3]=Math.max(z,bounds[3]);
      }
      yield* soil.capture(geometry,bounds,Math.atan2(r.b[1]-r.a[1],r.b[0]-r.a[0]));
     }
    }
    yield;
   }
   if(cell.root){
    const curb=yield* sides.geometry();
    if(curb)parts.push(curb);
    const geo=parts.length?mergeGeometries(parts,false):new T.BufferGeometry();
    if(geo){cell.paving=new T.Mesh(geo,this.pavement);cell.paving.name='Pavement outside carriageways';cell.paving.receiveShadow=true;cell.root.add(cell.paving);}
    if(soil&&cell.paving)this.treeSoil?.commit(cell.key,cell.paving,soil.fragments,cell.root.visible&&cell.paving.visible);
   }
  }finally{parts.forEach(g=>g.dispose());}
 }
 updateDrainage(seconds:number,rain:number){
  return this.covers?.updateDrainage(seconds,rain)??[];
 }
 update(seconds:number,viewer:{x:number;z:number},battery=false){
  if(this.dead)return;
  if(this.battery!==battery||seconds<this.last||Math.hypot(viewer.x-this.viewer.x,viewer.z-this.viewer.z)>45||this.last===-Infinity){
   this.last=seconds;this.viewer={x:viewer.x,z:viewer.z};this.battery=battery;this.tick++;
   this.selectDistricts(viewer);
   const tasks:{key:string;create:()=>Generator<void,void>}[]=[];
   const radius=battery?CITY_RADIUS.battery:CITY_RADIUS.high,selected:Cell[]=[];
   for(let x=Math.floor((viewer.x-radius)/240);x<=Math.floor((viewer.x+radius)/240);x++)for(let z=Math.floor((viewer.z-radius)/240);z<=Math.floor((viewer.z+radius)/240);z++){
    const c=this.cells.get(`${x}:${z}`);if(c&&Math.hypot(c.x-viewer.x,c.z-viewer.z)<radius+170)selected.push(c);
   }
   const distance=(c:Cell)=>(c.x-viewer.x)**2+(c.z-viewer.z)**2;
   selected.sort((a,b)=>distance(a)-distance(b));this.visible=new Set(selected);
   // Index close paving separately so distant surfaces can continue streaming.
   for(const c of selected){c.used=this.tick;if(!c.root&&distance(c)<(battery?300:520)**2)this.buildRoad(c).next();}
   for(const c of selected)if(c.root&&!c.paving&&distance(c)<(battery?300:520)**2)tasks.push({key:c.key+":paving",create:()=>this.buildPaving(c)});
   this.jobs.sync(tasks);
   for(const c of this.cache){
    c.root!.visible=this.visible.has(c);
    if(c.paving){
     c.paving.visible=distance(c)<(battery?380:650)**2;
     this.treeSoil?.setVisible(c.key,c.root!.visible&&c.paving.visible);
    }
   }
   const stale=[...this.cache].filter(c=>!this.visible.has(c)).sort((a,b)=>(a.used||0)-(b.used||0));
   while(this.cache.size>(battery?CITY_CACHE.battery:CITY_CACHE.high)&&stale.length)this.release(stale.shift()!);
  }
  // Always finish the viewer’s district first. Once the street is visible,
  // reserve every third turn of the same budget for nearby sidewalks. A
  // continuously moving viewer should not have to load the full 2.2km
  // district radius before the first nearby pavement can appear.
  const pavingTurn=this.jobs.length>0 && ++this.roadTurns%3===0 &&
    [...this.selectedDistricts].some(d=>d.root && distanceToBounds(viewer,d.bounds)<45);
  runCityWork(this.districtJobs.length && !pavingTurn ? this.districtJobs : this.jobs, battery);
  if(this.cache.size>(battery?CITY_CACHE.battery:CITY_CACHE.high)){
   const stale=[...this.cache].filter(c=>!this.visible.has(c)).sort((a,b)=>(a.used||0)-(b.used||0));
   while(this.cache.size>(battery?CITY_CACHE.battery:CITY_CACHE.high)&&stale.length)this.release(stale.shift()!);
  }
  if(this.opening?.district.root)this.releaseOpening();
  this.covers?.update(viewer,battery);
  const loadedDistricts=[...this.selectedDistricts].filter(d=>d.root).length;
  this.group.userData={cachedCells:this.cache.size,pendingJobs:this.jobs.length,
   cachedDistricts:this.districtCache.size,loadedDistricts,pendingDistricts:this.selectedDistricts.size-loadedDistricts,
   ready:loadedDistricts===this.selectedDistricts.size,radius:SURFACE_RADIUS};
 }
 private release(c:Cell){this.treeSoil?.evict(c.key);c.root?.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});c.root?.removeFromParent();c.root=undefined;c.paving=undefined;this.cache.delete(c);}
 dispose(){if(this.dead)return;this.dead=true;this.covers?.dispose();this.closeRange.value=0;this.pathAsphaltScan.ready.value=0;this.pathAsphaltScan.map.value=this.pathAsphaltScan.normalMap.value=this.pathAsphaltScan.roughnessMap.value=null;this.treeSoil?.dispose();this.treeSoil=undefined;this.pavingPanels=undefined;this.releaseOpening();this.districtJobs.dispose();this.jobs.dispose();this.slopes=undefined;this.materials.dispose();for(const d of this.districtCache)this.releaseDistrict(d);this.districts=[];this.selectedDistricts.clear();for(const c of this.cache)this.release(c);this.asphalt.dispose();this.pavement.dispose();this.group.clear();this.group.removeFromParent();}
}
