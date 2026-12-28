import { describe, it, expect } from 'vitest';
import { TyreSmoke } from './tyreSmoke';
import type { Racer } from './simulation.mjs';

const kart = {id:'test-kart',x:0,z:0,yaw:0,velocityYaw:0,speed:18,groundY:.9,bodyWidth:1.48,bodyLength:2} as Racer;
function getSplash(smoke:TyreSmoke) {
 const {kind,position,opacity}=smoke.mesh.geometry.attributes;
 const data=[];
 for(let i=0;i<kind.count;i++)if(kind.getX(i)===3&&opacity.getX(i)>0)
  data.push({x:position.getX(i),y:position.getY(i),z:position.getZ(i),opacity:opacity.getX(i)});
 return data;
}
describe('local wet tyre splash',()=>{
 it('emits only on the contacted wet wheel and reuses one fixed draw',()=>{
  const smoke=new TyreSmoke(),geo=smoke.mesh.geometry;
  smoke.update(1/60,[kart]);
  expect(getSplash(smoke)).toEqual([]);
  smoke.update(1/60,[kart],(x)=>x<0?1:0);
  const wet=getSplash(smoke);
  expect(wet.length).toBeGreaterThan(0);
  expect(wet.every(p=>p.x<0&&p.z<0&&p.y>.9)).toBe(true);
  expect(geo).toBe(smoke.mesh.geometry);
  expect(geo.attributes.kind.count).toBe(192);
  smoke.clear();expect(getSplash(smoke)).toEqual([]);
  smoke.dispose();
 });
 it('changes the fan, count and lifetime with depth, speed and real slip',()=>{
  function sample(speed:number,depth:number,velocityYaw=0){
   const fx=new TyreSmoke();
   try{
    const r={...kart,speed,velocityYaw,drifting:velocityYaw>0};
    for(let i=0;i<10;i++)fx.update(1/60,[r],x=>x<0?depth:0);
    const drops=getSplash(fx);
    let life=0;
    while(getSplash(fx).length && life<60){fx.update(1/60,[]);life++;}
    return {n:drops.length,reach:Math.abs(drops[0].x),life};
   }finally{fx.dispose();}
  }
  const cruise=sample(22,1),slide=sample(22,1,.38);
  for(const lower of [sample(8,1),sample(22,.5)]){
   expect(lower.reach).toBeLessThan(cruise.reach);
   expect(lower.n).toBeLessThan(cruise.n);
   expect(lower.life).toBeLessThan(cruise.life);
  }
  expect(slide.reach).toBeGreaterThan(cruise.reach);
  expect(slide.n).toBeGreaterThan(cruise.n);
  expect(slide.life).toBeGreaterThan(cruise.life);
 });
 it('does not emit airborne and scales down for reduced motion',()=>{
  const smoke=new TyreSmoke(),reduced=new TyreSmoke(true);
  smoke.update(1/60,[{...kart,airborne:true}],()=>1);
  expect(getSplash(smoke)).toEqual([]);
  for(let i=0;i<45;i++){smoke.update(1/60,[kart],()=>1);reduced.update(1/60,[kart],()=>1);}
  expect(getSplash(reduced).length).toBeLessThan(getSplash(smoke).length);
  smoke.dispose();reduced.dispose();
 });
});

describe('ordinary landing over wet and dry wheel patches',()=>{
  function land(sampleWater?:(x:number,z:number)=>number,reduced=false,speed=18){
    const smoke=new TyreSmoke(reduced);
    const approach={...kart,speed,airborne:true,racing:true};
    smoke.update(1/60,[approach],sampleWater);
    smoke.update(1/60,[{...approach,airborne:false,landingImpact:.9}],sampleWater);
    return smoke;
  }
  function contactDust(smoke:TyreSmoke){
    const {kind,position,opacity}=smoke.mesh.geometry.attributes;
    const dust=[];
    for(let i=0;i<kind.count;i++)if(kind.getX(i)===0&&opacity.getX(i)>0)
      dust.push({i,x:position.getX(i)});
    return dust;
  }
  it('suppresses wet-side dry smoke only; preserves dry-side dust and original splash slots',()=>{
    const dry=land(()=>0),split=land(x=>x<0?1:0),wet=land(()=>1),noRain=land();
    try{
      expect(contactDust(dry)).toEqual(contactDust(noRain));
      expect(contactDust(dry).length).toBe(6);
      expect(contactDust(split)).toEqual(contactDust(dry).filter(p=>p.x>0));
      expect(contactDust(wet)).toEqual([]);
      expect(getSplash(split)).toEqual(getSplash(wet).filter(p=>p.x<0));
      expect(getSplash(split)).toHaveLength(2);
      expect(getSplash(wet)).toHaveLength(4);
      split.update(1/60,[{...kart,airborne:false,landingImpact:.9}],x=>x<0?1:0);
      expect(contactDust(split)).toHaveLength(3);
    }finally{for(const smoke of [dry,split,wet,noRain])smoke.dispose();}
  });
  it('keeps low-speed wet landing clear and honors reduced motion',()=>{
    const slow=land(()=>1,false,5),reduced=land(()=>0,true),dry=land(()=>0,false,5);
    try{
      expect(contactDust(slow)).toEqual([]);
      expect(contactDust(reduced)).toEqual([]);
      expect(contactDust(dry)).toHaveLength(6);
    }finally{slow.dispose();reduced.dispose();dry.dispose();}
  });
});
