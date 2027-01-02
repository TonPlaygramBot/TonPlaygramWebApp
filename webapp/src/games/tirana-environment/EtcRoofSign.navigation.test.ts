// @vitest-environment node
import * as T from 'three';
import {expect,test} from 'vitest';
import {buildEtcRoofSign,ETC_ROOF_SIGN_SCALE} from './EtcRoofSign';

test('ETC sign is substantially larger with the existing two draw groups and roof contact points',()=>{
  const group=buildEtcRoofSign();
  try{
    expect(group.children).toHaveLength(2);
    const [letters,supports]=group.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    const letterBox=new T.Box3().setFromObject(letters,true);
    const supportBox=new T.Box3().setFromObject(supports,true);
    const size=letterBox.getSize(new T.Vector3());
    expect(size.x).toBeGreaterThan(4.02*1.64);
    expect(size.y).toBeGreaterThan(1.7*1.64);
    expect(size.z).toBeCloseTo(.25,6);
    expect(supportBox.min.y).toBeCloseTo(0,6);
    expect(supportBox.max.y).toBeGreaterThan(letterBox.min.y);
    expect(supportBox.max.z).toBeGreaterThan(letterBox.min.z);
    expect(ETC_ROOF_SIGN_SCALE).toBe(1.65);
    const ground=new Set<string>(),a=supports.geometry.attributes.position;
    for(let i=0;i<a.count;i++)if(Math.abs(a.getY(i))<1e-6){
      ground.add([a.getX(i),a.getZ(i)].map(v=>Math.round(v*1e5)/1e5).join(','));
    }
    const original=new Set<string>();
    for(const x of [-1.5,0,1.5])for(const dx of [-.06,.06])for(const z of [-.245,.205]){
      original.add([x+dx,z].map(v=>Math.round(v*1e5)/1e5).join(','));
    }
    expect(ground).toEqual(original);
    expect((letters.geometry.index?.count??letters.geometry.attributes.position.count)/3).toBe(212);
    expect((supports.geometry.index?.count??supports.geometry.attributes.position.count)/3).toBe(48);
    expect(letters.material.color.getHex()).toBe(0xe8e0d5);
    expect(letters.material.emissiveIntensity).toBe(.22);
    expect(letters.receiveShadow).toBe(true);
    for(const m of [letters,supports])for(const attribute of Object.values(m.geometry.attributes)){
      expect(Array.from(attribute.array).every(Number.isFinite)).toBe(true);
    }
  }finally{group.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}})}
});

test('all three glyphs are continuous, separately connected meshes after local vertex welding',()=>{
 const group=buildEtcRoofSign();
 try{
  const p=(group.children[0] as T.Mesh).geometry.attributes.position;
  const parent:number[]=[],seen=new Map<string,number>();
  const find=(i:number):number=>parent[i]===i?i:(parent[i]=find(parent[i]));
  const join=(i:number,j:number)=>{parent[find(i)]=find(j)};
  // ExtrudeGeometry returns non-indexed triangles. Weld matching positions
  // for this test only; the original geometry keeps hard/bevel normals.
  for(let i=0;i<p.count;i++){
    parent[i]=i;
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e5)).join(',');
    const prev=seen.get(key);
    if(prev!==undefined)join(i,prev);else seen.set(key,i);
    if(i%3)join(i,i-i%3);
  }
  expect(new Set(parent.map((_,i)=>find(i))).size).toBe(3);
 }finally{group.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}})}
});
