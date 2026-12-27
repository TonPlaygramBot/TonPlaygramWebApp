import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {BalconyLife,balconyVariant} from './balconyLife';
import {facadeModules} from './facadeCore.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {eastFronts} from '../tirana-tabakeve/eastFronts';
import {eastOwnsWall} from '../tirana-tabakeve/eastAnchors.mjs';
import {buildingDetails} from '../tirana-regional-detail/layout';
import {COMPLETION_MESHES} from './meshData.mjs';

type Bay=ReturnType<typeof facadeModules>[number];
function bay(row:number):Bay {
  return {x:0,y:4.8+row*3.2,z:0,yaw:0,buildingId:'fixture',model:'balcony_bay'};
}
function samples() {
  const found=new Map<number,Bay>();
  for(let row=0;row<500;row++){
    const b=bay(row);
    found.set(balconyVariant(b),b);
  }
  return found;
}
const view={x:0,z:8};
const find=(g:T.Group)=>g.getObjectByName('Tirana:balcony-life') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;

it('mounts all occupied variants inside the modelled slab, including wind displacement',()=>{
  const variants=samples();
  expect(variants.size).toBe(25);
  const slab=COMPLETION_MESHES.models.balcony_bay.find(p=>p.material==='stone')!.position;
  const extent=(axis:number)=>Math.max(...slab.filter((_,i)=>i%3===axis));
  const [width,deck,depth]=[0,1,2].map(extent);
  const root=new T.Group(),life=new BalconyLife(root);
  for(let i=0;i<25;i++){
    const b=variants.get(i)!;
    life.include(b,view,false);
    life.flush(i,false);
    const m=find(root);
    if(i>=16){expect(m.visible).toBe(false);continue;}
    const g=m.geometry,index=g.getIndex()!,{start,count}=g.drawRange;
    const p=g.getAttribute('position') as T.BufferAttribute,wind=g.getAttribute('cloth') as T.BufferAttribute;
    expect(index).toBeTruthy();
    expect(start).toBeGreaterThanOrEqual(0);
    expect(count).toBeGreaterThan(36);
    expect(count%3).toBe(0);
    expect(start+count).toBeLessThanOrEqual(index.count);
    // The draw range counts triangle indices. Only the uploaded prefix of
    // the reusable position and wind buffers belongs to this balcony.
    const active=p.updateRanges[0].count/p.itemSize;
    expect(active).toBeLessThanOrEqual(p.count);
    expect(wind.updateRanges[0].count).toBe(active);
    let sway=false;
    for(let k=start;k<start+count;k++){
      const j=index.getX(k);
      if(j>=active)throw Error('Balcony '+i+' references inactive vertex '+j);
      const flex=wind.getX(j);
      const x=Math.abs(p.getX(j))+.03*flex,y=p.getY(j)-b.y,z=p.getZ(j);
      if(!Number.isFinite(x+y+z)||x>=width||y<deck-.001||y>1.09||z<0||z+.037*flex>depth)
        throw Error('Balcony '+i+' exceeds its mount at '+[x,y,z].join(','));
      sway ||= flex>0;
    }
    expect(sway).toBe(i<6||i>=12);
  }
  life.dispose();
});

it('batches, culls and recycles decor and freezes wind when motion is reduced',()=>{
  const root=new T.Group(),life=new BalconyLife(root);
  const rows=Array.from({length:150},(_,i)=>bay(i));
  function refresh(battery:boolean,camera=view){
    for(const b of rows)life.include(b,camera,battery);
    life.flush(1,battery);
  }
  refresh(false,{x:0,z:-2});
  expect(root.children.length).toBe(0);
  refresh(false);
  expect(root.children.length).toBe(1);
  const mesh=find(root),g=mesh.geometry;
  expect(mesh.userData.balconies).toBe(56);
  const position=g.getAttribute('position') as T.BufferAttribute;
  const v=position.version;
  const shader={uniforms:{} as Record<string,{value:number}>,vertexShader:T.ShaderLib.standard.vertexShader};
  mesh.material.onBeforeCompile(shader as Parameters<typeof mesh.material.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('float gust');
  expect(shader.uniforms.balconyWind.value).toBe(1);
  life.clock(5,true);
  expect(shader.uniforms.balconyWind.value).toBe(0);
  refresh(false);
  expect(position.version).toBe(v);
  refresh(true);
  expect(mesh.userData.balconies).toBe(16);
  expect(g.drawRange.start+g.drawRange.count).toBeLessThanOrEqual(g.getIndex()!.count);
  refresh(false,{x:0,z:73});
  expect(mesh.visible).toBe(false);
  expect(g.drawRange.count).toBe(0);
  const geo=vi.spyOn(g,'dispose'),material=vi.spyOn(mesh.material,'dispose');
  life.dispose();life.dispose();
  expect(geo).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
  expect(root.children).toHaveLength(0);
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  try{
    const calm=new BalconyLife(root);
    calm.include(samples().get(1)!,view,false);
    calm.flush(0,false);
    find(root).material.onBeforeCompile(shader as Parameters<typeof mesh.material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    calm.clock(4,false);
    expect(shader.uniforms.balconyWind.value).toBe(0);
    calm.dispose();
  }finally{vi.unstubAllGlobals();}
});

it('gives all sixty authored east faces exclusive balcony, AC and trim ownership',()=>{
  const hosts=new Map(NEIGHBOURHOOD.buildings.map(b=>[b.id,b]));
  const fronts=eastFronts(NEIGHBOURHOOD.buildings);
  expect(fronts).toHaveLength(60);
  for(const f of fronts){
    const b={...hosts.get(f.id)!,h:f.high},e=f.edge;
    expect(eastOwnsWall(b,e)).toBe(true);
    expect(eastOwnsWall(b,{x:e.x+.03,z:e.z})).toBe(false);
    const owns=(p:{x:number;z:number})=>
      Math.abs((p.x-e.x)*e.nx+(p.z-e.z)*e.nz)<.18&&
      Math.abs((p.x-e.x)*e.ux+(p.z-e.z)*e.uz)<e.length/2-.05;
    const layer=facadeModules(b,{allowEstimatedHeight:true});
    expect(layer.some(p=>['balcony_bay','air_conditioner'].includes(p.model)&&owns(p))).toBe(false);
    expect(buildingDetails(b).some(p=>p.model!=='tank'&&p.yaw===e.yaw&&owns(p))).toBe(false);
  }
});
