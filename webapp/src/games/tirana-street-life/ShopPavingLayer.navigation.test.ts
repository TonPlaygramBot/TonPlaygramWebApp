import {it,expect,vi} from 'vitest';
import {ShopPavingLayer} from './ShopPavingLayer';
import {SIDEWALK_HEIGHT} from '../tiranastreets/shared/streetLayout.mjs';
import {SHOP_PAVING} from './shopPavingData.mjs';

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
 expect(blocked).toHaveBeenCalledTimes(SHOP_PAVING.length);
 const calls=blocked.mock.calls as unknown as number[][];
 const covered=SHOP_PAVING.every(([x,z,,,,,patches],i)=>{
  const [h,k,radius]=calls[i];
  if(h!==x||k!==z)return false;
  for(const [p] of patches)for(let j=0;j<p.length;j+=2)
   if(Math.hypot(p[j],p[j+1])*.001>radius)return false;
  return true;
 });
 expect(covered).toBe(true);
 layer.dispose();
});
