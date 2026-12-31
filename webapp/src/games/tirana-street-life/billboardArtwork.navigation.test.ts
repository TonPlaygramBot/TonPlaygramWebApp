// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { StreetLifeLayer } from './StreetLifeLayer';
import { billboardAtlas, paintBillboards } from './billboardArtwork';
import { facadeBillboardModels } from './facadeBillboards.mjs';
import { STREET_LIFE } from './registry.mjs';
import { buildStreetModel } from './streetModels.mjs';
import { WORLD } from '../tiranastreets/shared/world.mjs';

const roads = STREET_LIFE.advertising.map(site=>buildStreetModel(site,'advertising'));
const walls = facadeBillboardModels(WORLD,STREET_LIFE.advertising);
const faces = [...roads,...walls].flatMap(model=>model.signs);

function context() {
  const text:string[] = [];
  const ctx = new Proxy({
    measureText:()=>({width:80}),
    fillText:(name:string)=>text.push(name)
  },{get:(o,key)=>Reflect.has(o,key)?Reflect.get(o,key):()=>{}});
  return {text,ctx:ctx as unknown as CanvasRenderingContext2D};
}

it('keeps the two original roadside faces neutral and the frames inside the original envelope',()=>{
  expect(roads).toHaveLength(24);
  for(const board of roads) {
    expect(board.signs.map(s=>s.text)).toEqual(['TIRANË','TIRANË']);
    expect(board.signs.map(s=>s.yaw)).toEqual([0,Math.PI]);
    expect(board.parts.filter(p=>p.awningGlow)).toHaveLength(4);
    expect(board.parts.length).toBeLessThan(70);
    for(const {p,s} of board.parts){
      expect(Math.abs(p[0])+s[0]/2).toBeLessThanOrEqual(1.776);
      expect(Math.abs(p[2])+s[2]/2).toBeLessThanOrEqual(.4);
    }
  }
  for(const board of walls) {
    expect(board.parts.length).toBeLessThan(70);
    expect(board.parts.every(p=>p.p[1]-p.s[1]/2>5 && p.p[2]+p.s[2]/2<=.56)).toBe(true);
  }
});

it('packs original artwork in one bounded strip with a gutter, exact proportions and intact site names',()=>{
  const atlas = billboardAtlas(faces,3072,4018);
  expect(atlas.width).toBeLessThanOrEqual(4096);
  expect(atlas.height).toBeLessThanOrEqual(4096);
  expect(atlas.slots.size).toBe(8);
  const {text,ctx} = context();
  paintBillboards(ctx,atlas);
  expect(text).toEqual(expect.arrayContaining(['TIRANË','KULLA E SAHATIT','PIRAMIDA','MALI I DAJTIT','LIQENI ARTIFICIAL']));
  for(const {signs:[sign]} of walls) {
    expect(text.join(' ')).toContain(sign.text);
    expect(text).toContain(sign.caption);
  }
  let bottom = 0;
  for(const slot of atlas.slots.values()) {
    const [u,v,w,h] = slot.uv;
    expect(u).toBeGreaterThan(atlas.u);
    expect(v).toBeGreaterThan(0);
    expect(Math.max(u+w,v+h)).toBeLessThan(1);
    expect(slot.y).toBeGreaterThan(bottom);
    bottom = slot.y + slot.height;
    const aspect = slot.turned ? slot.height/slot.width : slot.width/slot.height;
    expect(aspect).toBeCloseTo(slot.face.s[0]/slot.face.s[1],2);
  }
  expect(atlas.slots.get('coast')?.turned).toBe(false);
  expect(billboardAtlas([],3072,4018)).toMatchObject({u:1,v:1,width:3072,height:4018});
});

it('draws both sides upright through the existing street atlas, including night light and racing exclusion',()=>{
  const {ctx} = context();
  const mock = vi.spyOn(HTMLCanvasElement.prototype,'getContext')
    .mockImplementation((()=>ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext);
  const site = STREET_LIFE.advertising[0];
  const data = {storefronts:[],fuel:[],stops:[],advertising:[site]};
  const live = new StreetLifeLayer(data);
  const track = {points:[{x:site.x-10,z:site.z},{x:site.x+10,z:site.z}],width:12};
  const race = new StreetLifeLayer(data,{profile:'racing',track});
  try {
    const getLabels=(layer:StreetLifeLayer)=>layer.group.children.find(o=>
      o instanceof T.InstancedMesh && o.geometry.hasAttribute('instanceAtlas')
    ) as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
    live.update(1,site,true,true);
    race.update(1,site,false,true);
    const mesh = getLabels(live);
    expect(mesh.count).toBe(2);
    expect(getLabels(race).count).toBe(0);
    for (let n=0;n<2;n++) {
      const matrix = new T.Matrix4();
      mesh.getMatrixAt(n,matrix);
      // Sideways packing maps the texture's +U axis to world up. The
      // normals still face opposite directions on the two street sides.
      expect(new T.Vector3().setFromMatrixColumn(matrix,0).y).toBeCloseTo(1.76);
      expect(new T.Vector3().setFromMatrixColumn(matrix,1).length()).toBeCloseTo(3.4);
      expect(new T.Vector3().setFromMatrixColumn(matrix,2).z).toBeCloseTo(Math.cos(site.yaw+n*Math.PI));
    }
    const uv=mesh.geometry.getAttribute('instanceAtlas');
    expect(uv.getY(0)).not.toEqual(uv.getY(1));
    expect(mesh.material.map).toBe(mesh.material.emissiveMap);
    live.setNightRetail();
    expect(mesh.material.emissiveIntensity).toBeGreaterThan(1);
    const dispose=vi.spyOn(mesh.material.map!,'dispose');
    live.dispose();
    live.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  } finally {live.dispose();race.dispose();mock.mockRestore();}
});


it('lights the mapped ETC facade board on the first Career frame without waiting for scene discovery',()=>{
  const {ctx}=context();
  const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext')
    .mockImplementation((()=>ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext);
  const texture=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
  const etc=walls.find(w=>w.id==='facade-board:etc-galeria')!;
  expect(etc).toBeDefined();
  const career=new StreetLifeLayer(STREET_LIFE,{careerDetail:true});
  const legacy=new StreetLifeLayer({storefronts:[],stops:[],fuel:[],advertising:[STREET_LIFE.advertising[0]]},{profile:'racing'});
  try{
    career.update(0,etc,false,true);
    const labels=career['labels'];
    const tile=career['posters'].slots.get('gallery')!;
    const uv=labels.geometry.getAttribute('instanceAtlas');
    const power=labels.geometry.getAttribute('instanceShopPower');
    const slot=Array.from({length:labels.count},(_,i)=>i).find(i=>
      [uv.getX(i),uv.getY(i),uv.getZ(i),uv.getW(i)].every((v,j)=>Math.abs(v-tile.uv[j])<1e-6));
    expect(slot).toBeDefined();
    expect(power.getX(slot!)).toBe(1);
    expect(power.getY(slot!)).toBe(0);
    expect(career['signMaterial'].emissiveIntensity).toBe(0);
    const tradeLighting=vi.spyOn(career['tradeSigns']!,'setCareerLight');
    const before=new T.Matrix4(),after=new T.Matrix4(),count=labels.count;
    labels.getMatrixAt(slot!,before);
    // No EnvironmentMaterialRegistry update is performed in this test.
    career.setCareerSignLight({hour:20,night:1,daylight:0});
    expect(career['signMaterial'].emissiveIntensity).toBeCloseTo(1.4);
    career.setCareerSignLight({hour:12,night:0,daylight:1});
    expect(career['signMaterial'].emissiveIntensity).toBe(0);
    career.setCareerSignLight({hour:23,night:1,daylight:0});
    expect(career['signMaterial'].emissiveIntensity).toBeCloseTo(.224);
    expect(tradeLighting.mock.calls.map(([level])=>level)).toEqual([1,0,.16]);
    labels.getMatrixAt(slot!,after);
    expect(after.equals(before)).toBe(true);
    expect(labels.count).toBe(count);
    const legacyIntensity=legacy['signMaterial'].emissiveIntensity;
    legacy.setCareerSignLight({hour:20,night:1,daylight:0});
    expect(legacy['signMaterial'].emissiveIntensity).toBe(legacyIntensity);
  }finally{career.dispose();legacy.dispose();texture.mockRestore();canvas.mockRestore();}
},60000);
