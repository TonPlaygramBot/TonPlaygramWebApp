// @vitest-environment node
import assert from 'node:assert/strict';
import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {OPERA_WAY,operaFront} from './OperaPalace';

it('limits the Tirana 27 opt-in to sixteen existing pier fronts and the pale fascia panel faces',()=>{
  const source=tirana.buildings.find(b=>b.id===OPERA_WAY)!;
  const existing=JSON.stringify(source);
  const e=operaFront(source.p)!;
  const ids=new Set([OPERA_WAY]);
  const before=new ReferenceFacades(tirana,ids);
  const after=new ReferenceFacades(tirana,ids,{operaPorticoFinish:true});
  try{
    type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const meshes=(layer:ReferenceFacades)=>
      layer.group.children[0].children as Mesh[];
    expect(meshes(after).map(m=>m.name)).toEqual(meshes(before).map(m=>m.name));
    for(const [i,stock] of meshes(before).entries()){
      const next=meshes(after)[i];
      assert.deepEqual(next.geometry.attributes.position.array,stock.geometry.attributes.position.array);
      assert.deepEqual(next.geometry.attributes.normal.array,stock.geometry.attributes.normal.array);
      assert.deepEqual(next.geometry.index?.array,stock.geometry.index?.array);
      if(!stock.name.endsWith(':stone')){
        assert.deepEqual(next.geometry.attributes.color.array,stock.geometry.attributes.color.array);
        assert.deepEqual(next.geometry.attributes.uv.array,stock.geometry.attributes.uv.array);
        expect(next.material.customProgramCacheKey()).toBe(stock.material.customProgramCacheKey());
        continue;
      }
      const {uv:uv0,color:c0,position:p}=stock.geometry.attributes;
      const {uv:uv1,color:c1}=next.geometry.attributes;
      const depth=(j:number)=>(p.getX(j)-e.x)*e.nx+(p.getZ(j)-e.z)*e.nz;
      const tagged:number[]=[],recoloured:number[]=[];
      for(let j=0;j<p.count;j++){
        if(uv1.getX(j)!==uv0.getX(j))tagged.push(j);
        if(c1.getX(j)!==c0.getX(j)||c1.getY(j)!==c0.getY(j)||c1.getZ(j)!==c0.getZ(j))recoloured.push(j);
      }
      expect(tagged).toHaveLength(16*6);
      expect(tagged.every(j=>Math.abs(depth(j)+.046)<.001&&Math.abs(uv1.getX(j)-uv0.getX(j)-256)<.00005)).toBe(true);
      expect(recoloured).toHaveLength(44*2*6);
      expect(recoloured.every(j=>Math.abs(depth(j)-.137)<.001)).toBe(true);
      assert.deepEqual(uv1.array.filter((_,j)=>j%2===1),uv0.array.filter((_,j)=>j%2===1));
      expect(next.material.customProgramCacheKey()).toBe('tirana27-opera-pier-stone-v1');
      assert.deepEqual(next.material.map?.image.data,stock.material.map?.image.data);
    }
    expect(JSON.stringify(source)).toBe(existing);
  }finally{before.dispose();after.dispose();}
},30000);


it('shares the stone texture, shades the recess and keeps civic geometry intact only in Career',()=>{
  const ids=new Set([OPERA_WAY,'175108137','236566880']);
  const control=new ReferenceFacades(tirana,ids,{operaPorticoFinish:true,financeFinish:true});
  const career=new ReferenceFacades(tirana,ids,{operaPorticoFinish:true,financeFinish:true,careerDetail:true});
  const parts=(layer:ReferenceFacades,id:string)=>layer.group.children.find(o=>o.userData.osmWay===id)!
    .children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  try{
    for(const id of ids){
      const models=parts(career,id),reference=parts(control,id);
      expect(models).toHaveLength(reference.length);
      for(const [i,m] of models.entries()){
        assert.deepEqual(m.geometry.attributes.position.array,reference[i].geometry.attributes.position.array);
      }
    }
    const stone=(layer:ReferenceFacades)=>parts(layer,OPERA_WAY).find(m=>m.name.endsWith(':stone'))!;
    expect(stone(control).material.bumpMap).toBeNull();
    expect(stone(career).material.bumpMap).toBe(stone(career).material.map);
    const original=stone(control).geometry.attributes.color.array;
    expect(stone(career).geometry.attributes.color.array.some((c,i)=>c<original[i])).toBe(true);
    const brick=(layer:ReferenceFacades,id:string)=>parts(layer,id).find(m=>m.material.name==='Career:brick');
    const bank=brick(career,'236566880')!;
    expect(brick(control,'236566880')).toBeUndefined();
    expect(bank.material.bumpMap).toBeTruthy();
    expect(brick(career,'175108137')!.material.bumpMap).toBe(bank.material.bumpMap);
  }finally{career.dispose();control.dispose();}
},30000);
