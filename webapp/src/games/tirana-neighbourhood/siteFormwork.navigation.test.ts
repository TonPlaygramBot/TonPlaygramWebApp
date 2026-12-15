import assert from 'node:assert/strict';
import * as T from 'three';
import {test} from 'vitest';
import {SITE_STATUS} from './constructionStatusData.mjs';
import {resolveConstruction} from './constructionStatus.mjs';
import {NEIGHBOURHOOD} from './data.mjs';
import {appendBuildingShell} from './buildingShell';
import {MappedBuildingCells} from './MappedBuildingCells';
import {siteFormwork} from './siteFormwork';
import {REVIEWED_WORK_SITES} from './reviewedWorkSites.mjs';
import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';

const sites=NEIGHBOURHOOD.buildings.filter(b=>b.tags?.building==='construction'||b.tags?.construction);
const kind=(id:string)=>(SITE_STATUS as Record<string,string>)[id];
const active=sites.filter(b=>kind(b.id)==='construction');
const updated=sites.filter(b=>['apartments','yes'].includes(kind(b.id)));

test('December site audit refreshes only matched construction tags without changing geometry',()=>{
  assert.equal(sites.length,193);
  assert.equal(active.length,148);
  assert.equal(updated.length,37);
  assert.equal(updated.filter(b=>kind(b.id)==='apartments').length,33);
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
  for(const raw of [...active,...REVIEWED_WORK_SITES]){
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
  console.info('Sites',active.length+REVIEWED_WORK_SITES.length,'triangles',total,'largest site',maxTriangles);
  for(const raw of sites.filter(b=>kind(b.id)!=='construction')) assert.equal(siteFormwork(resolveConstruction(raw)),null);
},30000);

test('new gates face their reviewed street and stay within the wall clearance',()=>{
  const stripe=new T.Color(0xe4a23e);
  for(const raw of REVIEWED_WORK_SITES){
    const g=siteFormwork(raw)!;
    const positions=g.getAttribute('position'), colours=g.getAttribute('color');
    const {p,gateEdge}=raw;
    let band=0;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),z=positions.getZ(i);
      const distance=(j:number)=>segmentDistance(x,z,p[j],p[(j+1)%p.length]);
      assert.ok(p.some((_,j)=>distance(j)<.13),raw.id);
      if(Math.abs(colours.getX(i)-stripe.r)<1e-5&&Math.abs(colours.getY(i)-stripe.g)<1e-5){
        assert.ok(Math.abs(distance(gateEdge)-.123)<.001,raw.id);
        band++;
      }
    }
    assert.equal(band,6,raw.id);
    g.dispose();
  }
});

test('both shell LODs add glass on reclassified buildings, batch relief on active sites only',()=>{
  const wall=new T.MeshStandardMaterial(), glass=new T.MeshStandardMaterial();
  const all=[...sites,...REVIEWED_WORK_SITES];
  const cells=new MappedBuildingCells(all,wall,glass,false,false,true);
  try{
    for(const raw of all){
      const windows:number[]=[];
      appendBuildingShell(raw,[],[],[],windows);
      assert.equal(windows.some(Boolean),updated.includes(raw),raw.id);
      const group=cells.build([raw],true);
      assert.equal(group.children.some(c=>c.userData.windows),updated.includes(raw),raw.id);
      const expected=kind(raw.id)==='construction'||REVIEWED_WORK_SITES.some(b=>b.id===raw.id);
      assert.equal(!!group.getObjectByName('Tirana construction formwork'),expected,raw.id);
      group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
    }
    const sample=cells.build(active.slice(0,3),true);
    assert.equal(sample.children.length,1);
    sample.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
  } finally {
    cells.dispose();wall.dispose();glass.dispose();
  }
},30000);
