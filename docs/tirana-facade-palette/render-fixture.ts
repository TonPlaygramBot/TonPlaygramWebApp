import * as T from '../../webapp/node_modules/three/build/three.module.js';
import {ReferenceFacades} from '../../webapp/src/games/tirana-city-source/ReferenceFacades';
import {CityRelief} from '../../webapp/src/games/tirana-east/CityRelief';
import {WORLD} from '../../webapp/src/games/tiranastreets/shared/world.mjs';
const weather={value:new T.Vector2()};
const options={careerDetail:true,abdiToptani:true,bankPortico:true,civicWeather:weather,financeFinish:true,etcCurtainFinish:true,etcDowntownGlassFinish:true,operaPorticoFinish:true,mondialLighting:true,internationalHotel:true,commercialGlassFinish:true};
const before=new ReferenceFacades(undefined,undefined,{...options,batchOpaquePalette:false});
const after=new ReferenceFacades(undefined,undefined,{...options,batchOpaquePalette:true});
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(800,600);renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const relief=new CityRelief();
const scene=new T.Scene();scene.background=new T.Color(0xc2c9cc);
const sun=new T.DirectionalLight(0xffead4,2);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:1,far:250});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.04;sun.shadow.bias=-.00015;
const hemi=new T.HemisphereLight(0xf0f4ff,0x665a49,1.8);scene.add(sun,sun.target,hemi,before.group,after.group);
const camera=new T.PerspectiveCamera(48,800/600,.25,1200);
const locations=['236566880','460696070','449527788','410277122','462244352','294276644'];
const info=[];
function choose(id:string){const b=WORLD.buildings.find(b=>b.id===id);if(!b)return undefined;const p=b.p;const c={x:p.reduce((a,p)=>a+p[0],0)/p.length,z:p.reduce((a,p)=>a+p[1],0)/p.length};let best=0,j=0;for(let i=0;i<p.length;i++){const l=Math.hypot(p[(i+1)%p.length][0]-p[i][0],p[(i+1)%p.length][1]-p[i][1]);if(l>best){best=l;j=i;}}const m={x:(p[j][0]+p[(j+1)%p.length][0])/2,z:(p[j][1]+p[(j+1)%p.length][1])/2};let dx=m.x-c.x,dz=m.z-c.z;const d=Math.hypot(dx,dz);dx/=d;dz/=d;return{...c,dx,dz,distance:Math.max(40,best*.8,d*2),height:b.h};}
(globalThis as any).renderPair=(id:string,night:boolean,allowed?:string[])=>{
 const b=choose(id);if(!b)return null;
 camera.position.set(b.x+b.dx*b.distance,Math.min(8,b.height*.28+2),b.z+b.dz*b.distance);camera.lookAt(b.x,b.height*.44,b.z);
 sun.position.set(b.x+45,80,b.z-45);sun.target.position.set(b.x,0,b.z);
 scene.background=new T.Color(night?0x202b40:0xc2c9cc);sun.intensity=night?.18:2;hemi.intensity=night?.5:1.8;
 weather.value.set(0,night?1:0);const results=[];
 for(const layer of [before,after]){
   before.group.visible=layer===before;after.group.visible=layer===after;
   // Render the actual building catalog with identical distance visibility;
   // omit async asset loading and the rest of the city in this fixture.
   for(const g of layer.group.children){if(g.userData.osmWay){const bounds=new T.Box3().setFromObject(g);const center=bounds.getCenter(new T.Vector3());g.visible=Math.hypot(center.x-camera.position.x,center.z-camera.position.z)<2400 && (!allowed||allowed.includes(g.userData.osmWay));}}
   relief.draw(renderer,scene,camera);relief.draw(renderer,scene,camera);
   results.push({photo:renderer.domElement.toDataURL('image/png'),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,error:renderer.getContext().getError()});
 }
 return {id,night,results};
};
(globalThis as any).candidateIds=before.group.children.filter(x=>x.userData.osmWay&&after.group.children.find(y=>y.userData.osmWay===x.userData.osmWay)?.children.some(m=>m instanceof T.Mesh&&m.material.name==='Tirana:opaque-facade-palette')).map(x=>({id:x.userData.osmWay,name:x.name}));
