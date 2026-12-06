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
 it('does not emit airborne and scales down for reduced motion',()=>{
  const smoke=new TyreSmoke(),reduced=new TyreSmoke(true);
  smoke.update(1/60,[{...kart,airborne:true}],()=>1);
  expect(getSplash(smoke)).toEqual([]);
  for(let i=0;i<45;i++){smoke.update(1/60,[kart],()=>1);reduced.update(1/60,[kart],()=>1);}
  expect(getSplash(reduced).length).toBeLessThan(getSplash(smoke).length);
  smoke.dispose();reduced.dispose();
 });
});
