// @vitest-environment node
import {it,expect} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {HousingDetails,housingGeometry} from './HousingDetails';
import {houseGrid,housingProfile} from './housingCore.mjs';
import {linkStreetSky} from '../tirana-neighbourhood/streetSky';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {houseMaterial} from './houseFinish';
import {residenceNumber,studentEntrance} from './studentResidences';

const building=(id:string)=>WORLD.buildings.find(b=>String(b.id)===id)!;

it('projects only the six glass vertices of each bay and leaves the shutter, sill, handle and door opaque',()=>{
 const b=building('396719982');
 const kit=housingGeometry(b,true),other=housingGeometry(b,true);
 const room=kit.getAttribute('cityBay'),kind=kit.getAttribute('houseSurface'),uv=kit.getAttribute('uv');
 expect(uv.normalized).toBe(true);
 expect([uv,kind,room].reduce((bytes,a)=>bytes+a.array.byteLength,0)).toBe(4*kit.getAttribute('position').count);
 expect(new Set(kind.array)).toEqual(new Set([0,1,3,4,5,6,7]));
 expect(new Set(room.array).size).toBeGreaterThan(2);
 expect(room.array).toEqual(other.getAttribute('cityBay').array);
 let panes=0;
 for(let i=0;i<room.count;i++){
   if(!room.getX(i))continue;
   const corners=new Set<number>();
   for(let j=0;j<6;j++){
     expect(room.getX(i+j)).toBe(room.getX(i));
     expect(kind.getX(i+j)).toBe(0);
     corners.add(uv.getX(i+j)+2*uv.getY(i+j));
   }
   expect(corners).toEqual(new Set([0,1,2,3]));
   i+=5;panes++;
 }
 expect(panes).toBeGreaterThan(1);
 kit.dispose();other.dispose();
});

it('keeps the entrance, sign and geometry intact across the three Studenti window styles and flat-roof houses',()=>{
 const flat=WORLD.buildings.find(b=>housingProfile(b)?.bay==='modern-house-bay'&&houseGrid(b,housingProfile(b)))!;
 expect(flat).toBeDefined();
 for(const b of [flat,building('548017164'),building('174188545'),building('1217286572')]){
   const kit=housingGeometry(b,true),preview=housingGeometry(b);
   const room=kit.getAttribute('cityBay').array;
   expect(room.length).toBe(kit.getAttribute('position').count);
   expect(room.some(code=>code>=96&&code<128)).toBe(true);
   for(const key of ['position','normal','color']){
     const bytes=(g:T.BufferGeometry)=>Buffer.from(g.getAttribute(key).array.buffer);
     expect(bytes(kit).equals(bytes(preview))).toBe(true);
   }
   // The final part is the unlit entry or, where surveyed, the sign.
   const sign=studentEntrance(b.id,facadeEdges(b.p))?residenceNumber(b.name??''):undefined;
   expect(room.slice(-(sign?.getAttribute('position').count??6)).every(code=>!code)).toBe(true);
   sign?.dispose();
   kit.dispose();preview.dispose();
 }
});

it('retains the streamed mesh on battery changes and only lights actual glazing at night',()=>{
 const b=building('396719982'),layer=new HousingDetails([b]);
 const viewer={x:b.p[0][0],z:b.p[0][1]};
 layer.setNightWindows();
 for(let i=0;i<8&&!layer.group.children.length;i++)layer.update(viewer,true);
 expect(layer.group.children).toHaveLength(1);
 const mesh=layer.group.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const base=mesh.material;
 expect(base.userData.environmentWindow).toBeUndefined();
 layer.update(viewer,false);
 const detail=mesh.material;
 expect(detail.userData.roomLighting).toBe(true);
 const shader={...T.ShaderLib.standard};
 detail.onBeforeCompile(shader as any,{} as any);
 expect(shader.fragmentShader).toContain('tiranaRoomLight(bay)');
 expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=step(.5,vTiranaPane.z)');
 expect(shader.fragmentShader).toContain('roughnessFactor=mix(roughnessFactor,.29,nearHouse)');
 layer.update(viewer,true);
 expect(mesh.material).toBe(base);
 expect(layer.group.children[0]).toBe(mesh);
 let disposed=0;
 for(const obj of [mesh.geometry,base,detail])obj.addEventListener('dispose',()=>disposed++);
 layer.dispose();expect(disposed).toBe(3);
 expect(layer.group.children).toHaveLength(0);
});

it('uses the live city sky only when it is linked to this renderer',()=>{
 const weather={value:new T.Vector2()},cloud={value:new T.Texture()};
 const m=houseMaterial(weather);
 const compile=()=>{
   const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>};
   m.onBeforeCompile(shader as any,{} as T.WebGLRenderer);
   return shader;
 };
 const key=m.customProgramCacheKey();
 const limited=compile();
 expect(limited.uniforms.paneCloudMap).toBeUndefined();
 expect(limited.uniforms.tiranaGlassWeather).toBe(weather);
 linkStreetSky(weather,{densityMap:cloud,time:{value:1},economy:{value:false},sunDirection:{value:new T.Vector3()},
   top:{value:new T.Color()},horizon:{value:new T.Color()},twilight:{value:0}});
 const full=compile();
 expect(m.customProgramCacheKey()).not.toBe(key);
 expect(full.uniforms.paneCloudMap).toBe(cloud);
 expect(full.fragmentShader).toContain('#define TIRANA_REFLECT_SKY');
 expect(full.fragmentShader).toContain('room*=frameSunlight(ray');
 expect(full.fragmentShader).toContain('room=tiranaWindowReflection(ray');
 m.dispose();cloud.value.dispose();
});
