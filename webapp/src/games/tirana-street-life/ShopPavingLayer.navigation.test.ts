import {it,expect,vi} from 'vitest';
import {ShopPavingLayer} from './ShopPavingLayer';
import {SIDEWALK_HEIGHT} from '../tiranastreets/shared/streetLayout.mjs';
import {SHOP_PAVING,SHOP_LANDINGS,SHOP_SHOULDERS,SHOP_PLANTERS} from './shopPavingData.mjs';
import {BARRIKADA} from './barrikadaData.mjs';

const viewer={x:342,z:-150};
it('streams one reusable buffer, raised connections and well skirts and releases them once',()=>{
 const layer=new ShopPavingLayer();
 const {mesh}=layer,g=mesh.geometry;
 expect(mesh.visible).toBe(false);
 layer.update(viewer,false);
 expect(mesh.visible).toBe(true);
 const p=g.getAttribute('position'),ix=g.getIndex()!,version=ix.version;
 expect(g.drawRange.count).toBeGreaterThan(80);
 expect(g.drawRange.count).toBeLessThanOrEqual(ix.count);
 const ys=Array.from(ix.array.slice(0,g.drawRange.count),i=>p.getY(i));
 expect(Math.max(...ys)).toBeCloseTo(SIDEWALK_HEIGHT);
 expect(Math.min(...ys)).toBeLessThan(0);
 layer.update({x:343,z:-150},false);
 expect(ix.version).toBe(version);
 layer.update(viewer,true);
 expect(ix.version).toBeGreaterThan(version);
 expect(g.drawRange.count).toBeLessThanOrEqual(ys.length);
 layer.update({x:9000,z:9000},false);
 expect(mesh.visible).toBe(false);
 expect(g.drawRange.count).toBe(0);
 const geometry=vi.spyOn(g,'dispose'),material=vi.spyOn(mesh.material,'dispose');
 layer.dispose();layer.dispose();layer.update(viewer,false);
 expect(mesh.visible).toBe(false);
 expect(geometry).toHaveBeenCalledTimes(1);
 expect(material).toHaveBeenCalledTimes(1);
});
it('reserves the entire shop pad when checking the kart track',()=>{
 const blocked=vi.fn(()=>true),layer=new ShopPavingLayer(blocked);
 layer.update(viewer,false);
 expect(layer.mesh.visible).toBe(false);
 const all=[...BARRIKADA,...SHOP_PAVING,...SHOP_LANDINGS,...SHOP_SHOULDERS];
 expect(blocked).toHaveBeenCalledTimes(all.length);
 const calls=blocked.mock.calls as unknown as number[][];
 const covered=all.every(([x,z,,,,,patches],i)=>{
  const [h,k,radius]=calls[i];
  if(h!==x||k!==z)return false;
  for(const [p] of patches)for(let j=0;j<p.length;j+=2)
   if(Math.hypot(p[j],p[j+1])*.001>radius)return false;
  return true;
 });
 expect(covered).toBe(true);
 layer.dispose();
});

it('fits a single level timber deck over a rising joint and reuses the finish buffer',()=>{
 const layer=new ShopPavingLayer();
 const levels=SHOP_PAVING.filter(row=>row[5]===1).slice(0,90).map(([x,z,yaw,d])=>
  layer.support({x:x+Math.sin(yaw)*d*.84,z:z+Math.cos(yaw)*d*.84,yaw}));
 expect(levels.every(h=>h>=.125&&h<=SIDEWALK_HEIGHT+.0071)).toBe(true);
 expect(levels.some(h=>h>.2)).toBe(true);
 expect(layer.support({x:0,z:0,yaw:1})).toBeGreaterThanOrEqual(.125);
 layer.update({x:-151.502,z:314.095},false);
 const g=layer.mesh.geometry,finish=g.getAttribute('pavingFinish');
 const values=Array.from(g.getIndex()!.array.slice(0,g.drawRange.count),i=>finish.getX(i));
 expect(new Set(values).size).toBe(3);
 expect(values.every(v=>[0,1,2].includes(v))).toBe(true);
 layer.update(viewer,true);
 expect(g.getAttribute('pavingFinish')).toBe(finish);
 layer.dispose();
});

it('streams one pot batch only with admitted landings, clear of conflicting furniture',()=>{
 const [x,z]=SHOP_PLANTERS[0],layer=new ShopPavingLayer();
 const mesh=layer.mesh.children[0] as import('three').InstancedMesh;
 const retire=vi.spyOn(mesh.geometry,'dispose');
 layer.update({x,z},false);
 expect(mesh.visible&&mesh.count>=1&&mesh.count<=24).toBe(true);
 const positions=mesh.geometry.attributes.position;
 for(let i=0;i<positions.count;i++)
  expect(Math.hypot(positions.getX(i),positions.getZ(i))).toBeLessThan(.29);
 layer.update({x,z},true);
 expect(mesh.count).toBeLessThanOrEqual(8);
 layer.update({x:9000,z:9000},true);
 expect(mesh.count).toBe(0);
 layer.dispose();layer.dispose();
 expect(retire).toHaveBeenCalledTimes(1);
 const occupied=new ShopPavingLayer(null,()=>true);
 occupied.update({x,z},false);
 expect(occupied.mesh.children[0].visible).toBe(false);
 occupied.dispose();
});
