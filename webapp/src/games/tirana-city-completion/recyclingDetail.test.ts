// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {expect,test,vi} from 'vitest';
import {CITY_COMPLETION} from './data.mjs';
import {isMappedRecycling,RECYCLING_DETAIL,updateWasteDetails} from './recyclingDetail';
import type {LitterBinDetail} from './LitterBinDetail';
test('only existing positively tagged container rows get recycling appearance',()=>{
 const waste=CITY_COMPLETION.fixtures.filter(p=>p.kind==='waste_container');
 expect(waste).toHaveLength(600);
 const positive=waste.filter(isMappedRecycling);expect(positive).toHaveLength(2);
 expect(waste.filter(p=>!isMappedRecycling(p))).toHaveLength(598);
 expect(isMappedRecycling({...positive[0],kind:'litter_bin'})).toBe(false);
 expect(CITY_COMPLETION.fixtures.filter(p=>p.kind!=='waste_container'&&isMappedRecycling(p))).toHaveLength(0);
});
test('variant pending or ready keeps one shared budget, identity and fallback',()=>{
 const tagged=CITY_COMPLETION.fixtures.filter(isMappedRecycling).map(p=>({...p,x:0,z:0}));
 const standard=Array.from({length:30},(_,i)=>({id:'neutral-'+i,kind:'waste_container',x:i,z:0}));
 const points=[...tagged,...standard], viewer={x:0,z:0};
 const ready=vi.fn((p:readonly typeof points[number][])=>new Set(p));
 const pending=vi.fn(()=>new Set());
 type Detail=Pick<LitterBinDetail,'update'>;
 for(const variant of [ready,pending]){
  const upgraded=updateWasteDetails(points,viewer,false,true,{update:ready} as unknown as Detail,{update:variant} as unknown as Detail);
  expect([...upgraded]).toHaveLength(16);expect([...upgraded]).toEqual(points.slice(0,16));
 }
 ready.mockClear();
 expect(updateWasteDetails(points,viewer,false,false,{update:ready} as unknown as Detail,{update:ready} as unknown as Detail).size).toBe(16);
 expect(ready.mock.calls[0][0]).toEqual([]);
 expect(updateWasteDetails(points,viewer,true,true,{update:ready} as unknown as Detail,{update:ready} as unknown as Detail).size).toBe(0);
});
test('recycling derivative changes only the original blue GLB color image',async()=>{
 const a=await readFile(new URL('../../../public/assets/tirana-streets/city-realism/dumpster-detail-blue-v1.glb',import.meta.url));
 const b=await readFile(new URL('../../../public'+RECYCLING_DETAIL.url,import.meta.url));
 const parse=(x:Buffer)=>{const n=x.readUInt32LE(12);return {json:JSON.parse(x.toString('utf8',20,20+n)),bin:x.subarray(28+n)}};
 const orig=parse(a),variant=parse(b);
 expect(variant.json.accessors).toEqual(orig.json.accessors);expect(variant.json.meshes).toEqual(orig.json.meshes);expect(variant.json.materials).toEqual(orig.json.materials);
 const view=(p:typeof orig,i:number)=>{const x=p.json.bufferViews[i];return p.bin.subarray(x.byteOffset||0,(x.byteOffset||0)+x.byteLength)};
 expect(variant.json.bufferViews).toHaveLength(orig.json.bufferViews.length);
 orig.json.bufferViews.forEach((_:unknown,i:number)=>expect(view(variant,i).equals(view(orig,i))).toBe(i!==1));
});
