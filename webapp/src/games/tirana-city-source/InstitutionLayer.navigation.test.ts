import {afterEach, expect, it, vi} from 'vitest';
import * as T from 'three';
import {InstitutionLayer} from './InstitutionLayer';
import {raisedInstitutionName} from './RaisedInstitutionName';
import {FLAG_ARTWORK} from './flagArtwork.mjs';
import type {CitySite} from './sourceCore.mjs';

vi.mock('../tiranastreets/shared/world.mjs', () => ({WORLD:{roads:[]}}));
vi.mock('../tirana-east/terrainCore.mjs', () => ({groundHeight:()=>0}));
vi.mock('./registry.mjs', () => ({CITY_PLACES:{sites:[],issues:[]}}));
vi.mock('./sourceData.mjs', () => ({CITY_SOURCE:{entrances:[]}}));
vi.mock('./businessSignRegistry.mjs', () => ({BUSINESS_SIGN_BUILDING_IDS:new Set()}));
vi.mock('./RaisedInstitutionName', () => ({raisedInstitutionName:vi.fn()}));
vi.mock('./sourceCore.mjs', () => ({
  frontage:()=>({x:0,z:0,nx:0,nz:1,yaw:0,length:12})
}));

afterEach(()=>{vi.restoreAllMocks();});

it('gives viewBox-only flags intrinsic dimensions matching the cloth before texture upload', async ()=>{
  const countries=Object.keys(FLAG_ARTWORK);
  const sites=[...countries,'AL'].map(country=>({country,category:'school',name:''} as CitySite));
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillRect(){},strokeRect(){},measureText:()=>({width:0})
  } as unknown as CanvasRenderingContext2D);
  const loader=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation((_url,loaded)=>{
    const texture=new T.Texture();
    loaded?.(texture);
    return texture;
  });
  const layer=new InstitutionLayer(sites);
  try {
    await layer.ready;
    expect(loader).toHaveBeenCalledTimes(countries.length);
    const flag=layer.group.getObjectByName('AL flag') as T.Mesh<T.PlaneGeometry>;
    expect(flag.frustumCulled).toBe(true);
    const sphere=flag.geometry.boundingSphere!;
    // Test both wind extrema at the hanging free corners.
    for(const y of [0,-1])for(const z of [-.085,.085])
      expect(sphere.containsPoint(new T.Vector3(1,y-.07,z))).toBe(true);
    const camera=new T.PerspectiveCamera(52,.46,.1,100);
    const frustum=new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
    flag.updateWorldMatrix(true,false);
    expect(frustum.intersectsObject(flag)).toBe(false);
    layer.group.position.z=-20;
    flag.updateWorldMatrix(true,false);
    expect(frustum.intersectsObject(flag)).toBe(true);
    for(const [index,country] of countries.entries()){
      const source=atob(FLAG_ARTWORK[country].split(',')[1]);
      const root=source.match(/<svg\b[^>]*>/)![0];
      expect(root).not.toMatch(/\s(?:width|height)=/);
      const prepared=atob(loader.mock.calls[index][0].split(',')[1]);
      const svg=new DOMParser().parseFromString(prepared,'image/svg+xml').documentElement;
      const width=Number(svg.getAttribute('width')),height=Number(svg.getAttribute('height'));
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      const viewBox=svg.getAttribute('viewBox')!;
      expect(root).toContain(`viewBox="${viewBox}"`);
      const [,,w,h]=viewBox.split(/\s+/).map(Number);
      expect(Math.abs(width*h/w-height)).toBeLessThanOrEqual(.5);
      const cloth=layer.group.getObjectByName(country+' flag') as T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>;
      expect(cloth.visible).toBe(true);
      expect(cloth.material.map).toBe(cloth.material.emissiveMap);
      expect(cloth.scale.x/cloth.scale.y).toBeCloseTo(w/h,6);
    }
  } finally {
    layer.dispose();
  }
});


it('finishes staged signs while standing still and rechecks distance after a quality change',()=>{
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillRect(){},strokeRect(){},fillText(){},measureText:()=>({width:20})
  } as unknown as CanvasRenderingContext2D);
  const build=vi.mocked(raisedInstitutionName).mockImplementation(()=>new T.Group());
  const sites=['A','B','C'].map(name=>({category:'school',name,height:8} as CitySite));
  const layer=new InstitutionLayer(sites);
  try {
    const viewer={x:80,z:0};
    for(let i=1;i<=3;i++){
      layer.update(i,viewer);
      expect(build).toHaveBeenCalledTimes(i);
    }
    const signs=layer.group.children.map(g=>g.getObjectByName('Institution name')!);
    layer.update(4,viewer);
    expect(signs.every(s=>!s.visible)).toBe(true);
    layer.update(5,viewer,true);
    expect(signs.every(s=>s.visible)).toBe(true);
    layer.update(6,{x:200,z:0},true);
    expect(layer.group.children.every(g=>!g.visible)).toBe(true);
  } finally {
    layer.dispose();
  }
});
