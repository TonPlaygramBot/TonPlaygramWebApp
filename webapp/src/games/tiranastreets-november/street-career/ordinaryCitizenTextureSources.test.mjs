// @vitest-environment node
import {describe,it,expect,beforeAll,afterAll,vi} from 'vitest';
import {webcrypto} from 'node:crypto';
beforeAll(()=>vi.stubGlobal('crypto',webcrypto));
afterAll(()=>vi.unstubAllGlobals());
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {createOrdinaryCitizenTextureSources} from './ordinaryCitizenTextureSources.mjs';

const url=i=>'/assets/tirana-streets/population/citizen-'+i+'.glb';
const id=i=>'tirana-citizen-'+i;
async function input(i){
 const b=await readFile(new URL('../../../../public'+url(i),import.meta.url));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
function fakeParsed(){
 const textures=[64,64,512,512,512,128].map(n=>{const t=new T.Texture({width:n,height:n});t.colorSpace=T.SRGBColorSpace;return t;});
 const associations=new Map(textures.map((x,i)=>[x,{textures:i}]));
 const scene={traverse:fn=>textures.forEach(map=>fn({isMesh:true,material:{map}}))};
 return {scene,parser:{associations},textures};
}
describe('ordinary citizen texture receipt scope',()=>{
 it('shares only all five exact image roles, not Texture ownership',async()=>{
  const book=createOrdinaryCitizenTextureSources(),a=fakeParsed(),b=fakeParsed();
  const t=await book.verify(id(0),url(0),await input(0));
  expect(t).not.toBeNull();expect(book.share(a,t)).toBe(true);expect(book.count).toBe(5);
  expect(book.share(b,await book.verify(id(1),url(1),await input(1)))).toBe(true);
  expect(a.textures[2]).not.toBe(b.textures[2]);expect(a.textures[2].source).toBe(b.textures[2].source);
  expect(book.share(a,t)).toBe(false);book.clear();expect(book.count).toBe(0);
 });
 it('rejects bad URL, id, modified bytes, forged and closed tokens',async()=>{
  const book=createOrdinaryCitizenTextureSources(),b=await input(0);
  expect(await book.verify('foreign',url(0),b)).toBeNull();
  expect(await book.verify(id(0),url(0)+'?changed',b)).toBeNull();
  expect(await book.verify(id(0),url(0),b.slice(0,20))).toBeNull();
  const bad=b.slice(0);new Uint8Array(bad)[20]^=1;
  expect(await book.verify(id(0),url(0),bad)).toBeNull();
  expect(book.share(fakeParsed(),{})).toBe(false);
  const token=await book.verify(id(0),url(0),b);book.clear();
  expect(book.share(fakeParsed(),token)).toBe(false);
  expect(await book.verify(id(0),url(0),b)).toBeNull();
 });
 it('does not partially mutate sources on invalid importer semantics',async()=>{
  const book=createOrdinaryCitizenTextureSources(),g=fakeParsed(),sources=g.textures.map(t=>t.source);
  g.textures[4].colorSpace=T.LinearSRGBColorSpace;
  expect(book.share(g,await book.verify(id(0),url(0),await input(0)))).toBe(false);
  expect(book.count).toBe(0);for(let i=0;i<sources.length;i++)expect(g.textures[i].source).toBe(sources[i]);
 });
});
