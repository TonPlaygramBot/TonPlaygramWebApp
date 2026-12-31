import assert from 'node:assert/strict';
import * as T from 'three';
import {test} from 'vitest';
import {SITE_STATUS} from './constructionStatusData.mjs';
import {resolveConstruction} from './constructionStatus.mjs';
import {NEIGHBOURHOOD} from './data.mjs';
import {appendBuildingShell} from './buildingShell';
import {MappedBuildingCells} from './MappedBuildingCells';
import {siteFormwork} from './siteFormwork';

const sites=NEIGHBOURHOOD.buildings.filter(b=>b.tags?.building==='construction'||b.tags?.construction);
const kind=(id:string)=>(SITE_STATUS as Record<string,string>)[id];
const active=sites.filter(b=>kind(b.id)==='construction');
const updated=sites.filter(b=>['apartments','yes'].includes(kind(b.id)));

test('December site audit refreshes only matched construction tags without changing geometry',()=>{
  assert.equal(sites.length,193);
  assert.equal(active.length,147);
  assert.equal(updated.length,38);
  assert.equal(updated.filter(b=>kind(b.id)==='apartments').length,34);
  assert.equal(Object.keys(SITE_STATUS).length,186);
  for(const raw of sites){
    const snapshot=JSON.stringify(raw), b=resolveConstruction(raw);
    if (active.includes(raw)) assert.equal(b.siteUnderConstruction,true);
    else if (updated.includes(raw)) {
      assert.equal(b.tags.building,kind(raw.id));
      assert.ok(!b.tags.construction);
      assert.ok(!b.siteUnderConstruction);
    } else assert.equal(b,raw); // Ruin, large changes and absent ID.
    assert.equal(raw.p,b.p);
    assert.equal(raw.h,b.h);
    assert.equal(JSON.stringify(raw),snapshot);
    const changed={...raw,tags:{building:'school'}};
    assert.equal(resolveConstruction(changed),changed);
  }
});

test('active works have finite bounded relief, no invented windows or storeys',()=>{
  let maxTriangles=0,total=0;
  for(const raw of active){
    const g=siteFormwork(resolveConstruction(raw));
    assert.ok(g,raw.id);
    const p=g.getAttribute('position');
    maxTriangles=Math.max(maxTriangles,p.count/3);
    total+=p.count/3;
    for(const name of ['normal','color','uv']){
      const attribute:T.BufferAttribute|T.InterleavedBufferAttribute=g.getAttribute(name);
      assert.equal(attribute.count,p.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    assert.ok(p.array.every(Number.isFinite));
    g.computeBoundingBox();
    assert.ok(g.boundingBox!.min.y>=0 && g.boundingBox!.max.y<raw.h);
    g.dispose();
  }
  assert.ok(maxTriangles<8500);
  console.info('Sites',active.length,'triangles',total,'largest site',maxTriangles);
  for(const raw of sites.filter(b=>kind(b.id)!=='construction')) assert.equal(siteFormwork(resolveConstruction(raw)),null);
},30000);

test('both shell LODs add glass on reclassified buildings, batch relief on active sites only',()=>{
  const wall=new T.MeshStandardMaterial(), glass=new T.MeshStandardMaterial();
  const cells=new MappedBuildingCells(sites,wall,glass,false,false,true);
  try{
    for(const raw of sites){
      const windows:number[]=[];
      appendBuildingShell(raw,[],[],[],windows);
      assert.equal(windows.some(Boolean),updated.includes(raw),raw.id);
      const group=cells.build([raw],true);
      assert.equal(group.children.some(c=>c.userData.windows),updated.includes(raw),raw.id);
      assert.equal(!!group.getObjectByName('Tirana construction formwork'),active.includes(raw),raw.id);
      group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
    }
    const sample=cells.build(active.slice(0,3),true);
    assert.equal(sample.children.length,1);
    sample.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
  } finally {
    cells.dispose();wall.dispose();glass.dispose();
  }
},30000);

test('generic construction face tone adds no mesh or texture work and retains byte-exact position/UV buffers',()=>{
 // Fictional rectangular and irregular fixtures; not placed in the city.
 const fixtures=[
  {id:'fictional-a',p:[[0,0],[16,0],[16,7],[0,7]],h:7,triangles:730,position:'85d11b7d',uv:'89fd5c85'},
  {id:'fictional-narrow',p:[[0,0],[3,0],[3,5],[0,5]],h:2.4,triangles:310,position:'18033368',uv:'27e0fd05'},
  {id:'fictional-raised',p:[[0,0],[16,2],[12,8],[8,6],[0,8]],h:9,minHeight:3,triangles:738,position:'def94b48',uv:'c0780385'},
  {id:'fictional-wide',p:[[0,0],[68,0],[68,8],[0,8]],h:15,triangles:2254,position:'b04088ee',uv:'bb5d0205'}
 ];
 // FNV-1a hashes of the existing pre-tone geometry on these four fixtures.
 const hash=(a:Float32Array)=>{
  let value=2166136261;
  for(const b of new Uint8Array(a.buffer,a.byteOffset,a.byteLength))
   value=Math.imul(value^b,16777619)>>>0;
  return value.toString(16).padStart(8,'0');
 };
 for(const f of fixtures){
  const g=siteFormwork({...f,siteUnderConstruction:true})!;
  assert.equal(g.getAttribute('position').count/3,f.triangles);
  assert.equal(hash(g.getAttribute('position').array as Float32Array),f.position);
  assert.equal(hash(g.getAttribute('uv').array as Float32Array),f.uv);
  const c=g.getAttribute('color').array;
  assert.ok(c.every(n=>Number.isFinite(n)&&n>=0&&n<=1));
  let toned=0;
  for(let i=0;i<c.length;i+=18){
   for(let k=0;k<3;k++){
    assert.equal(c[i+k],c[i+9+k]); // shared bottom corner
    assert.equal(c[i+6+k],c[i+12+k]); // shared upper corner
   }
   if(c[i]!==c[i+3]||c[i]!==c[i+6])toned++;
  }
  assert.ok(toned>0,f.id);
  assert.equal(siteFormwork({...f,siteUnderConstruction:false}),null);
  g.dispose();
 }
});
