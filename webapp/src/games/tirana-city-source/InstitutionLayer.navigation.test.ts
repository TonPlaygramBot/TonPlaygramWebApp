import {afterEach, expect, it, vi} from 'vitest';
import * as T from 'three';
import {InstitutionLayer} from './InstitutionLayer';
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
