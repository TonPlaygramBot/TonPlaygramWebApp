// @vitest-environment node
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {describe,expect,it,vi} from 'vitest';
import * as T from 'three';
import {CityAssetLoader} from '../CityAssetLoader';
import {cityAssetBytes} from '../cityAssetBytes.mjs';
import {registerVehicleSky} from '../../tirana-environment/vehicleSky';
import {CareerEntrance} from './CareerEntrance';
import {internationalHotelExterior} from '../../tirana-city-source/InternationalHotelExterior';
import {projectRegion} from '../../tirana-region/regionCore.mjs';
import {firedBrickTile} from '../../tirana-city-source/SquareFinish';

const dir='../assets-source/tirana-urban/';
const review=JSON.parse(readFileSync(dir+'square-review.json','utf8'));
const manifest=JSON.parse(readFileSync(dir+'hotel-entrance.json','utf8'));
const bytes=readFileSync('public/assets/tirana-streets/career-square/hotel-entrance.glb');
const hotel=review.landmarks.at(-1);
const near={x:-13,z:-225},far={x:0,z:60};
const makeOwner=(career=true)=>{
  const root=new T.Group(),owner=new T.Group();
  root.add(owner);
  owner.userData.osmWay=hotel.way;
  internationalHotelExterior(hotel.footprint,(_,m)=>owner.add(m),career?{value:new T.Vector2()}:undefined);
  return {owner,root};
};
const decode=async()=>{
  const loader=new CityAssetLoader();
  try{return (await loader.parseAsync(Uint8Array.from(bytes).buffer,'')).scene;}
  finally{loader.dispose();}
};
const flush=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

describe('Career square',()=>{
  it('keeps review data offline and checks four independent pins against retained contours',()=>{
    expect(review.runtimeReady).toBe(false);
    expect(projectRegion(review.origin,review.origin[0],review.origin[1])).toEqual({x:0,z:0});
    expect(review.landmarks).toHaveLength(4);
    for(const p of review.landmarks){
      expect(['exact','precision']).toContain(p.area);
      const [x,z]=p.controlXZ;
      expect(Math.min(...p.footprint.map(([a,b]:number[])=>Math.hypot(x-a,z-b)))).toBeLessThan(.02);
    }
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(manifest.sha256);
    expect(bytes.length).toBeLessThan(manifest.inputBytes);
  });
  it('loads the actual Meshopt detail once, faces the square and releases on crossing out',async()=>{
    const scene=await decode(),load=vi.fn(async()=>scene);
    const {owner,root}=makeOwner(),base=owner.children.length;
    const entrance=new CareerEntrance(root,load);
    for(let i=0;i<4;i++)entrance.update(near,false,0);
    await flush();
    entrance.update(near,false,0);
    expect(load).toHaveBeenCalledTimes(1);
    expect(owner.children.length).toBe(base+1);
    expect(scene.parent).toBe(owner);
    expect(scene.visible).toBe(true);
    const e=review.south;
    const p=new T.Vector3();
    let triangles=0;
    const limits=new T.Box3(),sample=new T.Vector3();
    for(const mesh of scene.children as T.Mesh[]){
      const g=mesh.geometry,pos=g.getAttribute('position');
      triangles+=g.index!.count/3;
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).add(scene.position);
        const x=p.x-e.x,z=p.z-e.z;
        limits.expandByPoint(sample.set(Math.abs(x*e.nz-z*e.nx),p.y,x*e.nx+z*e.nz));
      }
    }
    expect(limits.max.x).toBeLessThan(18);
    expect(limits.min.y).toBeGreaterThan(0);
    expect(limits.max.y).toBeLessThan(11);
    expect(limits.min.z).toBeGreaterThan(.043);
    expect(limits.max.z).toBeLessThan(.46);
    expect(triangles).toBe(manifest.triangles);
    const glass=(scene.getObjectByName('Lobby-glass') as T.Mesh).material as T.MeshStandardMaterial;
    const light=glass.emissiveIntensity;
    entrance.update(near,true,1);
    expect(glass.emissiveIntensity).toBeGreaterThan(light);
    const disposed=vi.spyOn(glass,'dispose');
    entrance.update(far,true,1);
    entrance.dispose();
    expect(disposed).toHaveBeenCalledOnce();
    expect(owner.children).toHaveLength(base);
  });
  it('uses the actual lobby pane, existing weather and the existing reflection sample',async()=>{
    const scene=await decode(),{root}=makeOwner(),renderer={} as T.WebGLRenderer;
    const entrance=new CareerEntrance(root,async()=>scene);
    const sky={night:{value:0},cloud:{value:.3}};
    const unlink=registerVehicleSky(renderer,sky);
    try{
      const mesh=scene.getObjectByName('Lobby-glass') as T.Mesh;
      const material=mesh.material as T.MeshStandardMaterial;
      const before=mesh.geometry;
      const materialKey=material.customProgramCacheKey();
      entrance.update(near,true,0);
      await flush();
      const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader,renderer);
      expect(mesh.geometry).toBe(before);
      expect(mesh.material).toBe(material);
      expect(material.transparent).toBe(false);
      expect(material.customProgramCacheKey()).not.toBe(materialKey);
      expect(shader.vertexShader).toContain('vLobby=vec2');
      expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=reveal');
      expect(shader.uniforms.cityNight).toBe(sky.night);
      expect(shader.uniforms.cityCloud).toBe(sky.cloud);
      expect(shader.fragmentShader.match(/textureCubeUV\(/g)?.length)
        .toBe(T.ShaderChunk.envmap_physical_pars_fragment.match(/textureCubeUV\(/g)?.length);
    }finally{unlink();entrance.dispose();}
  });
  it('keeps the base shell after failure, retries only on re-entry and discards late arrivals',async()=>{
    const {root,owner}=makeOwner(),scene=await decode();
    const disposed=vi.spyOn((scene.children[0] as T.Mesh).geometry,'dispose');
    const load=vi.fn(async()=>scene).mockRejectedValueOnce(new Error('missing'));
    const entrance=new CareerEntrance(root,load),base=owner.children.length;
    entrance.update(near,true,0);
    await flush();
    entrance.update(near,true,0);
    expect(load).toHaveBeenCalledTimes(1);
    entrance.update(far,true,0);
    entrance.update(near,true,0);
    entrance.dispose();
    await flush();
    expect(disposed).toHaveBeenCalledOnce();
    expect(owner.children).toHaveLength(base);
    expect(owner.visible).toBe(true);
  });
  it('keeps all six door bays readable before streaming and on a failed request, with no extra draw batch',async()=>{
    const {root,owner}=makeOwner(),legacy=makeOwner(false);
    const load=vi.fn(async()=>{throw new Error('offline')});
    const entrance=new CareerEntrance(root,load);
    const {x,z,nx,nz}=review.south;
    function depth(group:T.Group,u:number,y:number){
      const outside=new T.Vector3(x+nz*u+nx,y,z-nx*u+nz);
      const hit=new T.Raycaster(outside,new T.Vector3(-nx,0,-nz)).intersectObject(group)[0];
      return 1-hit.distance;
    }
    expect(depth(legacy.owner,0,.7)).toBeCloseTo(0,4);
    for(const phase of ['pending','offline']){
      entrance.update(near,true,0);
      if(phase==='offline')await flush();
      expect(owner.children.length).toBe(legacy.owner.children.length);
      for(let i=0;i<6;i++){
        const u=(i-2.5)*1.33;
        // Below the original window sill, inside the GLB shadow panel at 56 mm.
        expect(depth(owner,u,.7)).toBeCloseTo(.027,4);
        expect(depth(owner,u,3.4)).toBeCloseTo(.027,4);
      }
      expect(depth(owner,0,1.3)).toBeCloseTo(.027,4);
    }
    expect(load).toHaveBeenCalledTimes(1);
    entrance.dispose();
  });
  it('streams the small entrance ahead of the pending scenery backlog without adding a fourth transfer',async()=>{
    const {root}=makeOwner();
    const entrance=new CareerEntrance(root);
    const starts:string[]=[];
    let unlock!:()=>void;
    const hold=new Promise<void>(done=>{unlock=done;});
    vi.stubGlobal('fetch',async(url:string)=>{
      starts.push(url);
      if(url.startsWith('busy-'))await hold;
      return new Response(Uint8Array.from(bytes));
    });
    const scenery=['busy-1','busy-2','busy-3','background.glb'].map(url=>cityAssetBytes.load(url));
    try{
      entrance.update(near,true,0);
      expect(starts).toHaveLength(3);
      unlock();
      await Promise.all(scenery);
      expect(starts[3]).toMatch(/\/career-square\/hotel-entrance\.glb$/);
      await vi.waitFor(()=>expect(root.getObjectByName('Career-hotel-entrance')).toBeDefined(),{timeout:15000});
      entrance.update(near,true,0);
      expect(root.getObjectByName('Career-hotel-entrance')?.visible).toBe(true);
    }finally{
      unlock();
      await Promise.allSettled(scenery);
      entrance.dispose();
      cityAssetBytes.clear();
      vi.unstubAllGlobals();
    }
  });
  it('reserves the new glazing for Career and keeps relief data linear',()=>{
    for(const career of [false,true]){
      const {owner}=makeOwner(career);
      const pane=owner.children.find(o=>(o as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.userData.internationalHotelGlazing) as T.Mesh;
      expect(pane.geometry.hasAttribute('hotelBay')).toBe(career);
      if(career){
        const {hotelBay,position}=pane.geometry.attributes;
        expect(hotelBay.count).toBe(position.count);
        const positions=new Map<string,string>();
        for(let i=0;i<position.count;i++){
          const key=[position.getX(i),position.getY(i),position.getZ(i)].join(',');
          const value=[hotelBay.getX(i),hotelBay.getY(i),hotelBay.getZ(i)].join(',');
          if(positions.has(key))expect(value).toBe(positions.get(key));
          positions.set(key,value);
        }
        expect(positions.size).toBe(position.count*2/3);
      }
    }
    const tile=firedBrickTile();
    expect(tile.colorSpace).toBe(T.NoColorSpace);
    tile.dispose();
  });
});
