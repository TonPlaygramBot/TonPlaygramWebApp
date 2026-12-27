// @vitest-environment node
import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {ReferenceFacades} from './ReferenceFacades';
import {civicWindowMaterial, hasCivicWindows} from './CivicWindowFinish';
import {linkStreetSky} from '../tirana-neighbourhood/streetSky';
import {CLASSICAL_WINDOW_PANE} from './CivicBuildingDetails';
import {REFERENCE_BUILDINGS} from './profiles.mjs';

const weather=()=>({value:new T.Vector2()});
type FacadeMesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const shader=()=>({
  vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}
} as Parameters<T.Material['onBeforeCompile']>[0]);
test('civic glass uses the owning atmosphere even when it links after constructing the facades',()=>{
  const w=weather();
  const m=civicWindowMaterial(CLASSICAL_WINDOW_PANE,w),before=m.customProgramCacheKey();
  const densityMap={value:new T.Texture()};
  try{
    const fallback=shader();
    m.onBeforeCompile(fallback,{} as T.WebGLRenderer);
    expect(fallback.fragmentShader).not.toContain('#define TIRANA_REFLECT_SKY');
    expect(fallback.uniforms.tiranaGlassWeather).toBe(w);
    expect(fallback.uniforms.paneCloudMap).toBeUndefined();
    linkStreetSky(w,{densityMap,economy:{value:false},time:{value:30},sunDirection:{value:new T.Vector3()},top:{value:new T.Color()},horizon:{value:new T.Color()},twilight:{value:0}});
    expect(m.customProgramCacheKey()).not.toBe(before);
    const full=shader();
    m.onBeforeCompile(full,{} as T.WebGLRenderer);
    expect(full.uniforms.paneCloudMap).toBe(densityMap);
    w.value.set(.7,1);
    expect(full.uniforms.tiranaGlassWeather.value.y).toBe(1);
    expect(full.fragmentShader).toContain('#define TIRANA_REFLECT_SKY');
    expect(full.fragmentShader).toContain('room *= frameSunlight');
    expect(full.fragmentShader).toContain('if (paneEconomy) detail=0.');
    expect(full.fragmentShader).toContain('#ifndef USE_ENVMAP');
    const unlinked=civicWindowMaterial(CLASSICAL_WINDOW_PANE,weather());
    expect(unlinked.customProgramCacheKey()).toBe(before);
    unlinked.dispose();
  } finally {m.dispose();densityMap.value.dispose();}
});

test('retain original map, UVs, colour and draw batches while shading only rectangular panes',()=>{
  const entries=Object.entries(REFERENCE_BUILDINGS).filter(([,p])=>hasCivicWindows(p.style));
  const ids=new Set(entries.map(([id])=>id));
  const before=new ReferenceFacades(undefined,ids,{financeFinish:true});
  const after=new ReferenceFacades(undefined,ids,{financeFinish:true,civicWeather:weather()});
  try{
    const groups=after.group.children;
    expect(groups.length).toBeGreaterThanOrEqual(10);
    expect(groups).toHaveLength(before.group.children.length);
    const panes=new Set(), tiles=new Set<T.Texture>();
    const upgraded:string[]=[];
    groups.forEach((group,i)=>{
      const a=before.group.children[i];
      expect(group.userData).toEqual(a.userData);
      expect(group.children).toHaveLength(a.children.length);
      for(const [j,child] of group.children.entries()){
        // The independently animated Parliament entrance has its own nested
        // group and materials, outside the facade's merged colour batches.
        if(child instanceof T.Group){
          expect(a.children[j]).toBeInstanceOf(T.Group);
          expect(child.name).toEqual(a.children[j].name);
          expect(child.children.length).toEqual(a.children[j].children.length);
          continue;
        }
        const mesh=child as FacadeMesh, base=a.children[j] as FacadeMesh;
        const material=mesh.material;
        expect(material.color.getHex()).toEqual(base.material.color.getHex());
        for(const key of ['position','normal']){
          const bytes=(object:FacadeMesh)=>Buffer.from(object.geometry.getAttribute(key).array.buffer);
          expect(bytes(mesh).equals(bytes(base))).toBe(true);
        }
        if(material.bumpMap)tiles.add(material.bumpMap);
        if(material.color.getHex()!==CLASSICAL_WINDOW_PANE)continue;
        panes.add(material);
        upgraded.push(group.userData.osmWay);
        expect(material.name).toBe('Tirana:civic:recessed-glass');
        expect(material.metalness).toBe(0);
        expect(material.transparent).toBe(false);
        expect(material.userData.environmentWindow).toBeUndefined();
        expect(Buffer.from(mesh.geometry.getAttribute('uv').array.buffer).equals(
          Buffer.from(base.geometry.getAttribute('uv').array.buffer))).toBe(true);
      }
    });
    expect(upgraded).toContain('460695437');
    expect(upgraded).toContain('236566859');
    expect(upgraded).toContain('460696070');
    expect(panes.size).toBe(1);
    expect(tiles.size).toBe(1);
    const dispose=vi.fn();[...tiles][0].addEventListener('dispose',dispose);
    after.dispose();after.dispose();expect(dispose).toHaveBeenCalledTimes(1);
  } finally {before.dispose();after.dispose();}
},180000);
test('custom arches, commercial storefronts and the bespoke prime minister front retain their own materials',()=>{
 for(const style of ['prime-minister','etc','xheko','namazgja','sacred-heart','toptani','twin-towers']){
   expect(hasCivicWindows(style)).toBe(false);
 }
});
