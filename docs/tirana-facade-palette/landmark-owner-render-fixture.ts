import * as T from '../../webapp/node_modules/three/build/three.module.js';
import {MappedNeighbourhood} from '../../webapp/src/games/tirana-neighbourhood/MappedNeighbourhood';
import {ReferenceFacades} from '../../webapp/src/games/tirana-city-source/ReferenceFacades';
import {NEIGHBOURHOOD} from '../../webapp/src/games/tirana-neighbourhood/data.mjs';
import {LANDMARK_DATA} from '../../webapp/src/games/tirana-city-source/allLandmarks.mjs';
import {WORLD} from '../../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {CityRelief} from '../../webapp/src/games/tirana-east/CityRelief';
import {beginCityFrame} from '../../webapp/src/games/tiranastreets/renderSettings';
const mapped=new MappedNeighbourhood(true,true,true,true,{value:new T.Vector2()},true);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(900,640);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0xc3cbd3);
const hemi=new T.HemisphereLight(0xf6f7ff,0x776751,2),sun=new T.DirectionalLight(0xfff0da,2.4);scene.add(hemi,sun,sun.target,mapped.group);
const relief=new CityRelief(),camera=new T.PerspectiveCamera(44,900/640,.5,1800);
const sourceRows=(site:string)=>LANDMARK_DATA.buildings.filter(b=>b.site===site);
(globalThis as any).renderCoverage=async(site:string)=>{
 const rows=sourceRows(site),ids=new Set(rows.map(b=>b.id)),actual=NEIGHBOURHOOD.buildings.filter(b=>ids.has(b.id)),verts=actual.flatMap(b=>b.p);
 const c={x:verts.reduce((s,p)=>s+p[0],0)/verts.length,z:verts.reduce((s,p)=>s+p[1],0)/verts.length};
 const ready=(b:typeof actual[number])=>mapped.hasWall(b.id)||mapped.heroFallbacks.get(b.id)?.visible;
 let frames=0;
 for(;frames<900;frames++){beginCityFrame(60);mapped.update(c,false);if(actual.every(ready))break;}
 // Wait for real in-repo texture fetches; browser harness also checks requests.
 await Promise.race([mapped.ordinaryPlasterReady??Promise.resolve(),new Promise(resolve=>setTimeout(resolve,2500))]);
 const bounds=new T.Box2().setFromPoints(verts.map(p=>new T.Vector2(...p))),size=bounds.getSize(new T.Vector2()),span=Math.max(size.x,size.y);
 camera.position.set(c.x+span*.75,Math.max(60,span*.65),c.z+span*.95);
 camera.lookAt(c.x,12,c.z);sun.position.set(c.x-80,130,c.z-40);sun.target.position.set(c.x,0,c.z);
 mapped.group.visible=true;relief.draw(renderer,scene,camera);relief.draw(renderer,scene,camera);
 const production={photo:renderer.domElement.toDataURL(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,error:renderer.getContext().getError(),ready:actual.filter(ready).map(b=>b.id)};
 const selected=new ReferenceFacades(undefined,ids);scene.add(selected.group);mapped.group.visible=false;
 relief.draw(renderer,scene,camera);relief.draw(renderer,scene,camera);
 const inspector={photo:renderer.domElement.toDataURL(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,error:renderer.getContext().getError()};
 selected.dispose();mapped.group.visible=true;
 return{site,frames,rows:rows.map(b=>({id:b.id,legacy:b.h,active:WORLD.buildings.find(w=>w.id===b.id)?.h})),production,inspector};
};
