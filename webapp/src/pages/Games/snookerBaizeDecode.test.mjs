// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {describe,it,expect} from 'vitest';
import {buildSnookerProfile} from './snookerProceduralTable.js';

const raw=await readFile(new URL('../../../public/assets/snooker-royal/mesxwi/snooker-v1.bin',import.meta.url));
function fixture(fail=-1){
 let count=0,closed=0;const values=[];
 return {get count(){return count},get closed(){return closed},
  async decode(blob){const i=count++;if(i===fail)throw Error('decode failed');
    const image={width:1,height:1,blobSize:blob.size,close(){if(this.closed)throw Error('double close');this.closed=true;closed++;}};
    values.push(image);return image;},values};
}
describe('Snooker profile cloth replacement admission',()=>{
 it('raw and explicit gameplay profiles preserve geometry; only exact Baize maps omitted',async()=>{
  const a=fixture(),b=fixture();
  const old=await buildSnookerProfile(raw,a.decode),next=await buildSnookerProfile(raw,b.decode,{replaceBaize:true});
  expect(a.count).toBe(21);expect(b.count).toBe(18);
  expect(old.omittedBaize).toBe(false);expect(next.omittedBaize).toBe(true);
  const parts=x=>{const out=[];x.scene.traverse(m=>{if(m.isMesh)out.push(m);});return out;};
  const x=parts(old),y=parts(next);expect(x.length).toBe(22);expect(y.length).toBe(22);
  for(let i=0;i<x.length;i++){
    expect(y[i].name).toBe(x[i].name);expect(y[i].matrix.toArray()).toEqual(x[i].matrix.toArray());
    expect(y[i].geometry.attributes.position.array).toEqual(x[i].geometry.attributes.position.array);
    expect(y[i].geometry.index.array).toEqual(x[i].geometry.index.array);
    if(y[i].material.name==='Baize')expect(y[i].material.map).toBeNull();
    else expect(!!y[i].material.map).toBe(!!x[i].material.map);
  }
  old.dispose();next.dispose();expect(a.closed).toBe(21);expect(b.closed).toBe(18);
 });
 it('decode failures release every successfully decoded candidate bitmap',async()=>{
  const a=fixture(0);
  await expect(buildSnookerProfile(raw,a.decode,{replaceBaize:true})).rejects.toThrow('decode failed');
  expect(a.count).toBe(18);expect(a.closed).toBe(17);
 });
});
