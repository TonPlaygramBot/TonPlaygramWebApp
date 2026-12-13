// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {AgedHousingLayer} from './AgedHousingLayer';
import {HousingMetal} from './housingMetal';
import {textilePlan} from './housingTextiles';
import {AGED_HOUSING} from './housingRegistry.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {housingSeed} from './housingCore.mjs';
import {allowsFacadeAirConditioner} from './shopfrontClimate.mjs';
import {ECONOMY_RESIDENCE_IDS} from '../tiranastreets/street-career/cityEconomyDefinitions.mjs';

it('varies cloth by flat and leaves concrete canopies clear across the eligible map',()=>{
  const totals={line:0,rug:0,awning:0,bare:0};
  const decorated=new Set();
  for(const b of AGED_HOUSING){
    if(ECONOMY_RESIDENCE_IDS.has(String(b.id)))continue;
    const seed=housingSeed(b.id);
    for(const [edge,e] of facadeEdges(b.p).entries()){
      for(let row=1,y=5.05;y<b.h-1;row++,y+=3.2){
        if(!allowsFacadeAirConditioner(b,y-1.1))continue;
        for(let j=1;j<Math.floor(e.length/3.4);j+=3){
          if((seed+j+row)%3===0)continue;
          const plan=textilePlan(seed,edge,j,row,e.nz);
          totals[plan?.kind??'bare']++;
          if(plan)decorated.add(b.id);
          if(plan?.kind==='awning'&&(seed+row)%4===0)throw Error('Second roof on '+b.id);
        }
      }
    }
  }
  expect(decorated.size).toBeGreaterThan(480);
  expect(totals.bare).toBeGreaterThan(4000);
  for(const count of Object.values(totals))expect(count).toBeGreaterThan(1400);
});

it('fits both wall windings and caps each decoration at 60 triangles including the hems',()=>{
  const footprint=[[20,10],[10,20],[0,10],[10,0]];
  for(const ring of [footprint,footprint.slice().reverse()]){
    const e=facadeEdges(ring)[0],seen=new Set();
    for(let seed=0;seed<80;seed++){
      const plan=textilePlan(seed,0,1,1,e.nz);
      if(!plan)continue;
      seen.add(plan.kind);
      const metal=new HousingMetal();
      metal.openBalcony(e,e.length*.5,4,seed,0,1,1);
      const g=metal.geometry(),{position,uv,normal}=g.attributes;
      expect(position.count/3).toBeLessThanOrEqual(60);
      let still=false,sway=false;
      for(let i=0;i<position.count;i++){
        const dx=position.getX(i)-e.x,dz=position.getZ(i)-e.z;
        const h=position.getY(i)-4,depth=e.nx*dx+e.nz*dz;
        const wind=uv.getY(i)*.027;
        if(h<0||h>2.014||depth-wind<.06||depth+wind>1.2||
          Math.abs(e.ux*dx+e.uz*dz)+wind>.974||!Number.isFinite(depth+h+normal.getX(i)))
          throw Error('Out-of-bounds '+plan.kind);
        if(uv.getX(i)<0){still ||= !wind;sway ||= wind>0;}
      }
      expect(still&&sway).toBe(true);
      g.dispose();
    }
    expect(seen.size).toBe(3);
  }
});

it('shares one steel draw and animates only free edges while respecting battery and motion settings',()=>{
  const b=AGED_HOUSING.find(host=>String(host.id)==='404972881');
  const motion={matches:false};
  vi.stubGlobal('matchMedia',()=>motion);
  const layer=new AgedHousingLayer([b],false);
  try{
    layer.update(0,b);
    const model=layer.group.children[0];
    expect(model.children).toHaveLength(5);
    expect(model.userData.textiles).toEqual({line:7,rug:5,awning:6});
    const steel=model.children[3] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,{value:number}>};
    steel.material.onBeforeCompile(shader as Parameters<typeof steel.material.onBeforeCompile>[0],{} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain('clothWind');
    expect(shader.fragmentShader).toContain('metalnessFactor*=1.-vLinen');
    expect(shader.uniforms.clothWind.value).toBe(1);
    layer.update(.02,b,true);
    expect(shader.uniforms.clothWind.value).toBe(0);
    motion.matches=true;
    layer.update(.03,b);
    expect(shader.uniforms.clothWind.value).toBe(0);
    expect(shader.uniforms.clothClock.value).toBe(.03);
    layer.update(1,{x:1e6,z:1e6});
    expect(model.visible).toBe(false);
    layer.update(2,b);
    expect(model.visible).toBe(true);
    expect(model.children[3]).toBe(steel);
  }finally{layer.dispose();vi.unstubAllGlobals();}
});
