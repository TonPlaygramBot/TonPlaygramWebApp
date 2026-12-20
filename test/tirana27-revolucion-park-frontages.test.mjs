import assert from 'node:assert/strict';
import test from 'node:test';
import { createParkFrontages } from '../webapp/src/games/tiranastreets-november/revolucion/parkFrontages.ts';
import { cafeWalls, parkHedges } from '../webapp/src/games/tiranastreets-november/revolucion/parkEdges.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets-november/shared/centralWorld.mjs';

test('park terraces share their mapped scene coordinates with the walking edges and release both draws',()=>{
  const parks=createParkFrontages();
  const meshes=[...parks.group.children];
  assert.equal(meshes.length,2);
  const [cafe,rinia]=meshes;
  assert.equal(cafe.userData.poi,3841889257);
  assert.equal(cafe.userData.wall,1280985014);
  assert.equal(rinia.userData.fountain,233519336);
  let disposals=0;
  for (const mesh of meshes) {
    const {geometry,material}=mesh;
    for (const item of [geometry,material]) item.addEventListener('dispose',()=>disposals++);
    assert.ok(WORLD.buildings.some(b=>b.id===String(mesh.userData.building)));
    assert.ok(geometry.index.count/3<30000);
    assert.ok(geometry.attributes.position.count<32000);
    for(const key of ['position','normal','color','uv']) assert.ok(geometry.attributes[key].array.every(Number.isFinite));
    geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox;
    for (const segment of mesh===cafe ? cafeWalls : parkHedges) {
      for (const [x,z] of segment) assert.ok(x>=min.x && x<=max.x && z>=min.z && z<=max.z);
    }
  }
  parks.dispose();
  parks.dispose();
  assert.equal(disposals,4);
  assert.equal(parks.group.children.length,0);
});

test('both customer gates and the Taivani walks retain the full three-metre footpath',()=>{
  const parks=createParkFrontages();
  for (const mesh of parks.group.children) {
    const geometry=mesh.geometry;
    const vertices=geometry.attributes.position;
    geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox;
    let checked=0;
    for(const {a,b,walk,w} of WORLD.roads) {
      if (!walk || Math.max(a[0],b[0])<min.x-w || Math.min(a[0],b[0])>max.x+w ||
          Math.max(a[1],b[1])<min.z-w || Math.min(a[1],b[1])>max.z+w) continue;
      const dx=b[0]-a[0],dz=b[1]-a[1];
      const len=dx*dx+dz*dz;
      checked++;
      for (let i=0;i<vertices.count;i++) {
        if (vertices.getY(i)<.14 || vertices.getY(i)>2.3) continue;
        const x=vertices.getX(i)-a[0],z=vertices.getZ(i)-a[1];
        const t=Math.min(1,Math.max(0,(x*dx+z*dz)/len));
        assert.ok((x-dx*t)**2+(z-dz*t)**2>=1.5**2);
      }
    }
    assert.ok(checked>=7);
  }
  parks.dispose();
});

test('garden leaves and café glazing share one deterministic atlas and release it exactly once',()=>{
  const initial=globalThis.document;
  const text=[];
  const ctx={beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},ellipse(){},fillRect(){},
    createLinearGradient(){return {addColorStop(){}};},fillText(label){text.push(label);}};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try {
    const gardens=createParkFrontages();
    const [a,b]=gardens.group.children;
    assert.equal(a.material.map,b.material.map);
    assert.equal(a.material.map.image.width,512);
    assert.equal(a.material.map.image.height,512);
    assert.ok(a.material.alphaTest>0);
    assert.deepEqual(text,['LULISHTE 1 MAJ']);
    let disposed=0;
    a.material.map.addEventListener('dispose',()=>disposed++);
    gardens.dispose();
    gardens.dispose();
    assert.equal(disposed,1);
  } finally {
    if (initial===undefined) delete globalThis.document;
    else globalThis.document=initial;
  }
});
