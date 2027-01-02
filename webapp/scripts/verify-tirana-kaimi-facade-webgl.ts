// Local browser fixture for the actual streamed district shell and existing
// production shader. Serve compiled JS and pinned environment texture assets
// locally. Not a full game, terrain survey, or hardware FPS test.
import * as T from 'three';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {MappedBuildingCells} from '../src/games/tirana-neighbourhood/MappedBuildingCells';
import {reviewedBuildingHeight} from '../src/games/tirana-city-source/reviewedBuildingHeights.mjs';
import {buildingGround} from '../src/games/tirana-east/terrainCore.mjs';
import {urbanLightLevel} from '../src/games/tirana-environment/urbanLightingCore.mjs';
const ids=new Set(['1317373407','1317373408','1317373409','1317373413','1317373410','1317373411']);
const rows=NEIGHBOURHOOD.buildings.filter(b=>ids.has(b.id)).map(b=>reviewedBuildingHeight(b,NEIGHBOURHOOD.buildings));
const career=new URLSearchParams(location.search).has('career');
const night=new T.Vector2(0,0),weather={value:night,wetness:{value:0}};
const wall=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});
const glass=new T.MeshStandardMaterial({color:0x365761,roughness:.3,metalness:.3});
if(career){wall.userData.tiranaStreetGlass=glass.userData.tiranaStreetGlass=true;wall.userData.streetGlassWeather=glass.userData.streetGlassWeather=weather;}
const cells=new MappedBuildingCells(rows,wall,glass,false,true,true,career,career);
type Internal={districts:{root?:T.Group}[];viewer:{x:number,z:number};buildDistrict(d:unknown):Iterable<void>;facadeAtlas:{ready:Promise<boolean>;readyResponse:Promise<boolean>;readyPlaster:Promise<boolean>}};
const internal=cells as unknown as Internal;internal.viewer={x:2510,z:180};
for(const d of internal.districts){for(const _ of internal.buildDistrict(d)){};if(d.root)d.root.visible=true;}
const scene=new T.Scene();scene.background=new T.Color(0xc1d1db);scene.add(cells.group);
const ground=new T.Mesh(new T.PlaneGeometry(300,400),new T.MeshStandardMaterial({color:0x687c59,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.set(2515,-.08,240);scene.add(ground);
const hemi=new T.HemisphereLight(0xdce8ff,0x77735d,2.2);scene.add(hemi);
const sun=new T.DirectionalLight(0xffecd2,2.1);sun.position.set(2440,95,80);scene.add(sun);sun.target.position.set(2515,0,210);scene.add(sun.target);
const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});renderer.setSize(1000,700);renderer.setPixelRatio(1);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;document.body.append(renderer.domElement);
const camera=new T.PerspectiveCamera(48,1000/700,.1,1500);
const b=rows.find(b=>b.id==='1317373408')!,base=buildingGround(b);
// Exact base wall texture path and settings from MappedNeighbourhood.
const baseWall=Promise.all(([["diff","map"],["nor_gl","normalMap"],["rough","roughnessMap"]] as const).map(async ([suffix,key])=>{
 const texture=await new T.TextureLoader().loadAsync('/assets/tirana-streets/materials/plastered_wall_02-'+suffix+'.jpg');
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;if(key==='map')texture.colorSpace=T.SRGBColorSpace;
 wall[key]=texture;wall.normalScale.set(.22,.22);wall.needsUpdate=true;
})).then(()=>true);
const ready=Promise.all([internal.facadeAtlas.ready,internal.facadeAtlas.readyResponse,internal.facadeAtlas.readyPlaster,baseWall]);
const views={
 long:{from:[2483,39,135],target:[2510,base+11,204]},
 end:{from:[2435,26,201],target:[2475,base+11,225]},
 close:{from:[2508,7,171],target:[2518,base+10,205]},
 back:{from:[2545,34,285],target:[2524,base+11,231]},
} as const;
const result=await ready;
const api={
 ready:result,
 career,
 render(view:keyof typeof views,afterDark=false){
  const v=views[view];camera.position.set(...v.from);camera.lookAt(...v.target);
  night.y=afterDark?1:0;wall.emissive.set('#ffe2b4');wall.emissiveIntensity=urbanLightLevel({night:afterDark?1:0,daylight:afterDark?0:1,hour:afterDark?21:12},'apartment')*1.15;hemi.intensity=afterDark?.22:2.2;sun.intensity=afterDark?.04:2.1;scene.background=new T.Color(afterDark?0x142337:0xc1d1db);renderer.render(scene,camera);
  return {view,afterDark,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,glError:renderer.getContext().getError(),ready:result};
 },
};
Object.assign(window,{kaimiQA:api});
