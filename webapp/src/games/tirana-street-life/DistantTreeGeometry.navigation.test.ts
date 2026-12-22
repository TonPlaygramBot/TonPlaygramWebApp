import {expect,it} from 'vitest';
import {distantTreeGeometry,treeBatchPlan} from './DistantTreeGeometry';
const shapes=['upright','umbrella','column','garden'];
it('shares only the byte-identical opaque distant upright and garden geometries',()=>{
 const a=distantTreeGeometry('upright'),b=distantTreeGeometry('garden'),c=distantTreeGeometry('column'),d=distantTreeGeometry('umbrella');
 for(const k of ['wood','leaves'] as const){
  for(const name of ['position','normal','uv'])expect(a[k].getAttribute(name).array).toEqual(b[k].getAttribute(name).array);
  expect(a[k].index?.array).toEqual(b[k].index?.array);
 }
 expect(a.leaves.attributes.position.array).not.toEqual(c.leaves.attributes.position.array);
 expect(a.leaves.attributes.position.array).not.toEqual(d.leaves.attributes.position.array);
 for(const geo of [a,b,c,d]){geo.wood.dispose();geo.leaves.dispose();}
});
it('only combines far fallback; every near and medium shape retains capacity',()=>{
 const counts=new Map(shapes.map((s,i)=>[s,[1000,320,24,700][i]]));
 const plan=treeBatchPlan(shapes,counts,6000);
 expect(plan.filter(p=>p.lod<2)).toEqual(shapes.flatMap(shape=>[0,1].map(lod=>({shape,lod,capacity:Math.min(counts.get(shape)!,lod===0?64:384),alias:undefined}))));
 expect(plan.filter(p=>p.lod===2)).toEqual([{shape:'upright',lod:2,capacity:1700,alias:'garden'},{shape:'umbrella',lod:2,capacity:320,alias:undefined},{shape:'column',lod:2,capacity:24,alias:undefined}]);
});
it('preserves lone profile plans and caps the shared batch at the existing global visible cap',()=>{
 const solo=treeBatchPlan(shapes,new Map([['garden',9000]]),6000);
 expect(solo.find(p=>p.lod===2)).toEqual({shape:'garden',lod:2,capacity:6000,alias:undefined});
 expect(treeBatchPlan(shapes,new Map([['upright',8000],['garden',9000]]),6000).find(p=>p.lod===2)).toEqual({shape:'upright',lod:2,capacity:6000,alias:'garden'});
 expect(treeBatchPlan(shapes,new Map(),6000)).toEqual([]);
});
