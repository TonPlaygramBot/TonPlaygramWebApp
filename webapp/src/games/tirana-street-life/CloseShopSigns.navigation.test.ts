// @vitest-environment node
import {expect, it, vi, afterEach} from 'vitest';
import {CloseShopSigns} from './CloseShopSigns';
import type {ShopFace} from './ReviewedShopFinish';

afterEach(()=>vi.unstubAllGlobals());

const face=(id:number):ShopFace=>({atlas:id,text:'Dyqan '+id,s:[3,.5,1],p:[0,0,0],yaw:0,bg:'#fff',fg:'#000'});

it('keeps four nearby rows, reuses them across order changes and releases the small page',()=>{
 const ctx=new Proxy({},{get:()=>()=>{}});
 const create=vi.fn(()=>({getContext:()=>ctx}));
 vi.stubGlobal('document',{createElement:create});
 const cache=new CloseShopSigns(12);
 const paint=vi.fn(()=>true);
 function stream(ids:number[]){
   cache.begin();
   ids.forEach((id,i)=>cache.consider(i,face(id),id));
   cache.finish(paint);
   return Array.from(cache.row.array.slice(0,ids.length));
 }
 expect(stream([22,30])).toEqual([0,0]);
 expect(create).not.toHaveBeenCalled();
 expect(stream([5,3,2,4,1,1])).toEqual([0,3,2,4,1,1]);
 expect(paint).toHaveBeenCalledTimes(4);
 const texture=cache.texture.value!;
 const version=texture.version;
 expect(texture.image).toMatchObject({width:512,height:384});
 expect(stream([1,4,2,3])).toEqual([1,4,2,3]);
 expect(paint).toHaveBeenCalledTimes(4);
 expect(texture.version).toBe(version);
 const next=stream([5,4,1,3]);
 expect(next).toEqual([2,4,1,3]);
 expect(paint).toHaveBeenCalledTimes(5);
 expect(texture.version).toBeGreaterThan(version);
 expect(stream([32])).toEqual([0]);
 expect(cache.row.array.every(n=>n===0)).toBe(true);
 const dispose=vi.spyOn(texture,'dispose');
 cache.dispose();
 expect(dispose).toHaveBeenCalledOnce();
 expect(cache.texture.value).toBeNull();
});

it('leaves unavailable art, narrow plates, transport and poster slots on the original atlas',()=>{
 const ctx=new Proxy({},{get:()=>()=>{}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
 const cache=new CloseShopSigns(8);
 const paint=vi.fn(()=>false);
 cache.begin();
 cache.consider(0,{...face(1),brand:'unloaded'},3);
 cache.consider(1,{...face(2),diagramX:0},2);
 cache.consider(2,{...face(3),platform:17},2);
 cache.consider(3,{...face(4),poster:'art'},1);
 cache.consider(4,{...face(5),s:[.4,.45,1]},2);
 cache.finish(paint);
 expect(paint).toHaveBeenCalledOnce();
 expect(cache.row.array.every(n=>n===0)).toBe(true);
 cache.finish(()=>true);
 expect(cache.row.getX(0)).toBe(1);
 cache.dispose();
});
