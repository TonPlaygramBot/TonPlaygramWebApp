// @vitest-environment node
import {createHash} from 'node:crypto';
import {expect,test} from 'vitest';
import * as T from 'three';
import {ReferenceFacades} from './ReferenceFacades';
import {batchFacadePalette} from './FacadePaletteBatch';

const options={careerDetail:true,abdiToptani:true,bankPortico:true,civicWeather:{value:new T.Vector2()},
 financeFinish:true,etcCurtainFinish:true,etcDowntownGlassFinish:true,operaPorticoFinish:true,
 mondialLighting:true,internationalHotel:true,commercialGlassFinish:true};
function snapshot(layer:ReferenceFacades){
  let meshes=0,triangles=0,colorBytes=0;
  const rows=layer.group.children.map(group=>{
    const hash=createHash('sha256');
    // Each unmodified triangle stays in the original traversal order.
    // Material RGB is expanded to the same Float32 values that the GPU gets.
    group.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      meshes++;
      const g=o.geometry as T.BufferGeometry,p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,c=g.attributes.color;
      triangles+=(g.index?.count??p.count)/3;
      if(o.material.name==='Tirana:opaque-facade-palette')colorBytes+=c.array.byteLength;
      const rgb=o.material.color as T.Color|undefined;
      const values=new Float32Array(p.count*11);
      for(let i=0;i<p.count;i++){
        values.set([p.getX(i),p.getY(i),p.getZ(i),n?.getX(i)??0,n?.getY(i)??0,n?.getZ(i)??0,uv?.getX(i)??0,uv?.getY(i)??0,
          (rgb?.r??1)*(c?.getX(i)??1),(rgb?.g??1)*(c?.getY(i)??1),(rgb?.b??1)*(c?.getZ(i)??1)],i*11);
      }
      hash.update(Buffer.from(values.buffer));
      if(g.index)hash.update(Buffer.from(g.index.array.buffer,g.index.array.byteOffset,g.index.array.byteLength));
    });
    const shell=group.children[0] as T.Mesh;
    return {name:group.name,metadata:group.userData,geometry:hash.digest('hex'),shell:shell?.geometry?.attributes.position.count};
  });
  return {meshes,triangles,colorBytes,rows};
}
test.each([false,true])('full catalog retains source geometry and color with career options %s',career=>{
  const o=career?options:{};
  const baseline=new ReferenceFacades(undefined,undefined,{...o,batchOpaquePalette:false});
  const optimized=new ReferenceFacades(undefined,undefined,{...o,batchOpaquePalette:true});
  try{
    const a=snapshot(baseline),b=snapshot(optimized);
    console.log(JSON.stringify({career,baseline:a.meshes,optimized:b.meshes,triangles:b.triangles,extraColorBytes:b.colorBytes}));
    expect(b.rows).toEqual(a.rows);
    expect(b.triangles).toBe(a.triangles);
    expect(b.meshes).toBeLessThan(a.meshes-67);
    if(!career)expect(b.meshes).toBeLessThan(400);
    expect(b.colorBytes).toBeLessThanOrEqual(4_000_000);
    const dispose=viablePalette(optimized);expect(dispose).toBeTruthy();
    let disposed=0;dispose!.addEventListener('dispose',()=>disposed++);
    optimized.dispose();optimized.dispose();expect(disposed).toBe(1);
  }finally{baseline.dispose();optimized.dispose();}
},30000);
function viablePalette(layer:ReferenceFacades){
  let m:T.Material|undefined;
  layer.group.traverse(o=>{if(o instanceof T.Mesh&&o.material.name==='Tirana:opaque-facade-palette')m=o.material;});
  return m;
}
test('never merges shell, dynamic or transparent materials and preserves known order-sensitive frontages',()=>{
 const g=new T.Group(),plain=new Set<T.Mesh>();
 const mesh=(color:number)=>new T.Mesh(new T.BoxGeometry().toNonIndexed(),new T.MeshStandardMaterial({color,roughness:.88,metalness:0}));
 const shell=mesh(0x123456),first=mesh(0x123456),second=mesh(0x987654),dynamic=mesh(0x555555),glass=mesh(0x999999),third=mesh(0xffffff);
 dynamic.material.userData.environmentWindow=true;glass.material.transparent=true;
 g.add(shell,first,second,dynamic,glass,third);for(const m of g.children){m.castShadow=true;m.receiveShadow=true;plain.add(m as T.Mesh);}
 g.userData.osmWay='256162004';
 expect(batchFacadePalette([g],plain)).toBeUndefined();expect(g.children).toHaveLength(6);
 delete g.userData.osmWay;
 const palette=batchFacadePalette([g],plain);
 try{expect(g.children).toHaveLength(5);expect(g.children[0]).toBe(shell);expect(g.children.slice(2)).toEqual([dynamic,glass,third]);expect(palette?.vertexColors).toBe(true);}
 finally{g.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});for(const m of plain)(m.material as T.Material).dispose();palette?.dispose();}
});
