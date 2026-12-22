import {expect,it} from 'vitest';
import * as T from 'three';
import {CITY_GRID,cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {CityRelief} from '../tirana-east/CityRelief';
import {SidewalkTreeSoil} from './sidewalkTreeSoil';

it('keeps soil and paver corners on the real donor plane after clipped vertices sample CityRelief',()=>{
 const {x,z,step,nx,nz}=CITY_GRID;
 // Pick an anonymous synthetic square on a varying DEM plane, not a city fixture.
 let chosen:{x:number;z:number}|undefined;
 for(let i=2;i<nx-2&&!chosen;i+=3)for(let j=2;j<nz-2;j+=3){
  const a=x+i*step,b=z+j*step;
  if(Math.abs(cityAltitude(a-2,b-2)+cityAltitude(a+2,b+2)-2*cityAltitude(a,b))>.003 &&
   Math.min(Math.abs(a%240),240-Math.abs(a%240),Math.abs(b%240),240-Math.abs(b%240))>4){chosen={x:a,z:b};break;}
 }
 expect(chosen).toBeDefined();const {x:a,z:b}=chosen!;
 const donor=new T.BufferGeometry(),p=[a-2,b-2,a-2,b+2,a+2,b-2,a+2,b-2,a-2,b+2,a+2,b+2];
 donor.setAttribute('position',new T.Float32BufferAttribute(p.flatMap((n,k)=>k%2?[]:[n,.155,p[k+1]]),3));
 const root=new T.Group(),layer=new SidewalkTreeSoil([{id:'neutral',x:a,z:b}]);layer.setRimMaterial(()=>new T.MeshStandardMaterial());
 const owner=`${Math.floor(a/240)}:${Math.floor(b/240)}`,job=layer.collector(owner);
 for(const _ of job.capture(donor,[a-2,b-2,a+2,b+2])){}
 layer.commit(owner,root,job.fragments);
 expect(layer.coverage()).toEqual({centers:1,beds:1});expect(root.children).toHaveLength(2);
 const p0=donor.getAttribute('position');for(let i=0;i<p0.count;i++)p0.setY(i,p0.getY(i)+cityAltitude(p0.getX(i),p0.getZ(i)));
 const donorMesh=new T.Mesh(donor,new T.MeshBasicMaterial({side:T.DoubleSide})),ray=new T.Raycaster();let maxCorrection=0;
 for(const child of root.children as T.Mesh[]){
  expect((child.material as T.Material).userData.tiranaDonorRelief).toBe(true);
  const q=child.geometry.getAttribute('position'),correction=child.geometry.getAttribute('tiranaDonorReliefCorrection');expect(correction.count).toBe(q.count);
  for(let i=0;i<q.count;i+=3){
   const x=(q.getX(i)+q.getX(i+1)+q.getX(i+2))/3,z=(q.getZ(i)+q.getZ(i+1)+q.getZ(i+2))/3;
   let y=0;for(let j=0;j<3;j++){const k=i+j;expect(q.getY(k)).toBeCloseTo(.155,5);maxCorrection=Math.max(maxCorrection,Math.abs(correction.getX(k)));y+=(q.getY(k)+cityAltitude(q.getX(k),q.getZ(k))+correction.getX(k))/3;}
   ray.set(new T.Vector3(x,y+2,z),new T.Vector3(0,-1,0));expect(ray.intersectObject(donorMesh)[0]?.point.y).toBeCloseTo(y,3);
  }
 }
 expect(maxCorrection).toBeGreaterThan(.0001);layer.dispose();donor.dispose();(donorMesh.material as T.Material).dispose();
});

it('applies the compensation only inside flagged CityRelief materials and preserves the shared shader hooks',()=>{
 const relief=new CityRelief(),camera=new T.PerspectiveCamera(),scene=new T.Scene(),ordinary=new T.MeshStandardMaterial(),bed=new T.MeshStandardMaterial();
 bed.userData.tiranaDonorRelief=true;const before=bed.onBeforeCompile,key=bed.customProgramCacheKey();
 const direct=(_camera:T.Camera,_scene:T.Scene,_geometry:T.BufferGeometry,material:T.Material)=>{
  const shader={vertexShader:T.ShaderLib.standard.vertexShader,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0];material.onBeforeCompile(shader,renderer);
  expect(shader.vertexShader.includes('attribute float tiranaDonorReliefCorrection;')).toBe(material===bed);
  expect(shader.vertexShader.includes('tiranaOffset += tiranaDonorReliefCorrection;')).toBe(material===bed);
  expect(material.customProgramCacheKey().endsWith(':donor')).toBe(material===bed);
 };
 const renderer={renderBufferDirect:direct,render(){for(const material of [ordinary,bed])renderer.renderBufferDirect(camera,scene,new T.BufferGeometry(),material,scene,null as never);}} as unknown as T.WebGLRenderer;
 relief.draw(renderer,scene,camera);expect(bed.onBeforeCompile).toBe(before);expect(bed.customProgramCacheKey()).toBe(key);expect(renderer.renderBufferDirect).toBe(direct);relief.dispose();ordinary.dispose();bed.dispose();
});
