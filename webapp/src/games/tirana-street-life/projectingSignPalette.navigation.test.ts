// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {ProjectingSigns,projectingSign} from './ProjectingSigns';
import {windowPlan} from './shopWindows.mjs';
import {CinematicAtmosphere} from '../tirana-environment/CinematicAtmosphere';
import {environmentAt} from '../tirana-environment/weatherCore.mjs';
import {urbanLightLevel} from '../tirana-environment/urbanLightingCore.mjs';

afterEach(()=>vi.unstubAllGlobals());
it('retains the enamel artwork palette through the actual atmosphere clock, without changing other light tints or intensities',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,.65,.1,1200);
 const renderer={toneMappingExposure:1} as T.WebGLRenderer;
 vi.stubGlobal('Path2D',class {});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})});
 const signs=new ProjectingSigns();
 const site={id:'abc',buildingId:'1',width:4,kind:'cafe'};
 const mount=projectingSign(site,windowPlan(site),false)!;
 signs.begin();signs.add(mount,new T.Matrix4(),3,false,true);signs.end();
 scene.add(signs.mesh);
 const plain=new T.MeshStandardMaterial({emissive:0xffffff});plain.userData.environmentLight='business';plain.userData.nightIntensity=.92;
 const mapped=new T.MeshStandardMaterial({emissive:0x8bb7cd,emissiveMap:new T.Texture()});mapped.userData.environmentLight='business';mapped.userData.nightIntensity=.92;
 scene.add(new T.Mesh(new T.PlaneGeometry(1,1),plain),new T.Mesh(new T.PlaneGeometry(1,1),mapped));
 const atmosphere=new CinematicAtmosphere(scene,renderer,17);
 const times:number[]=[];
 for(const hour of [0,3,6,9,12,15,18,21,23]) {
  let best=0,error=100;
  for(let t=0;t<2*24*180;t+=10){const h=environmentAt(17,t).hour;const e=Math.abs(h-hour);if(e<error){error=e;best=t;}}
  times.push(best);
 }
 try {
  for(const battery of [false,true])for(const seconds of times){
   atmosphere.update(seconds,camera,battery);
   const p=environmentAt(17,seconds),expected=urbanLightLevel(p,'business')*.92;
   expect(signs.mesh.material.emissive.getHex(),`enamel at hour ${p.hour}`).toBe(0xffffff);
   expect(plain.emissive.getHex()).toBe(0xffe2b4);
   expect(mapped.emissive.getHex()).toBe(0x8bb7cd);
   for(const material of [signs.mesh.material,plain,mapped])expect(material.emissiveIntensity).toBeCloseTo(expected,8);
  }
 }finally{atmosphere.dispose();signs.dispose();plain.dispose();mapped.emissiveMap?.dispose();mapped.dispose();}
});
