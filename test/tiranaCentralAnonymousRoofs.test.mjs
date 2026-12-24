import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../webapp/public/vendor/three/build/three.module.js';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';
import {cityFacadeCharacter} from '../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs';
import {centralAnonymousRoofEligible,partitionCentralAnonymousRoof} from '../webapp/src/games/tiranastreets-november/centralAnonymousRoofs.mjs';
const host=readFileSync(new URL('../webapp/src/games/tiranastreets-november/cityBaseRenderer.ts',import.meta.url),'utf8');
const bytes=o=>Object.values(o.attributes).reduce((s,a)=>s+a.array.byteLength,0);
function sourceShell(b){
 const shape=new T.Shape(b.p.map(p=>new T.Vector2(p[0],-p[1]))),g=new T.ExtrudeGeometry(shape,{depth:b.h,bevelEnabled:false,steps:1}).rotateX(-Math.PI/2);
 const pos=g.getAttribute('position'),norm=g.getAttribute('normal'),uv=g.getAttribute('uv');
 for(let j=0;j<pos.count;j++){const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j),nx=norm.getX(j),ny=norm.getY(j);uv.setXY(j,(Math.abs(nx)>.5?z:x)/5,Math.abs(ny)>.5?z/5:y/5)}
 g.setAttribute('color',new T.Uint8BufferAttribute(Uint8Array.from({length:pos.count*3},(_,j)=>j%255),3,true));
 g.setAttribute('bllokuFrontage',new T.Uint8BufferAttribute(new Uint8Array(pos.count),1,true));return g;
}
test('anonymous current central shell caps change only their material UV; all other vertices/attributes exact',()=>{
 let buildings=0,roofTriangles=0,shellTriangles=0,oldBytes=0,newBytes=0;
 for(const b of WORLD.buildings){if(!centralAnonymousRoofEligible(b,cityFacadeCharacter(b)))continue;
  const g=sourceShell(b),pos=g.getAttribute('position'),norm=g.getAttribute('normal'),q=partitionCentralAnonymousRoof(T,g);assert.ok(q);buildings++;
  let a=0,c=0;for(let j=0;j<pos.count;j+=3){const isRoof=[j,j+1,j+2].every(k=>norm.getY(k)>.999);
   for(let k=j;k<j+3;k++){if(isRoof){const P=q.roof.attributes.position,N=q.roof.attributes.normal,U=q.roof.attributes.uv;
    for(let d=0;d<3;d++){assert.equal(P.getComponent(a,d),pos.getComponent(k,d));assert.equal(N.getComponent(a,d),norm.getComponent(k,d));}
    assert.ok(Math.abs(U.getX(a)-pos.getX(k)/1.2)<.00015&&Math.abs(U.getY(a)-pos.getZ(k)/1.2)<.00015);a++;
   }else{for(const [key,attr] of Object.entries(g.attributes)){const dst=q.shell.getAttribute(key);assert.ok(dst.array.constructor===attr.array.constructor&&dst.normalized===attr.normalized&&dst.itemSize===attr.itemSize);for(let d=0;d<attr.itemSize;d++)assert.equal(dst.array[c*attr.itemSize+d],attr.array[k*attr.itemSize+d]);}c++;}}}
  assert.equal(a,q.roof.getAttribute('position').count);assert.equal(c,q.shell.getAttribute('position').count);assert.equal(a+c,pos.count);
  roofTriangles+=a/3;shellTriangles+=c/3;oldBytes+=bytes(g);newBytes+=bytes(q.shell)+bytes(q.roof);g.dispose();q.shell.dispose();q.roof.dispose();
 }
 assert.ok(buildings>100&&roofTriangles>0&&shellTriangles>roofTriangles);assert.ok(newBytes<=oldBytes);
});
test('skip nonordinary/named/reviewed/explicit roof and marked or malformed geometry',()=>{
 const b={p:[[0,0],[18,0],[18,14],[0,14]],h:9},ch={id:'city-neutral'};
 assert.ok(centralAnonymousRoofEligible(b,ch));
 for(const x of [{name:'named'},{neighbourhood:true},{special:'hero'},{part:true},{sourceBuildingId:'other'},{reviewedWall:0},{reviewedElevation:0},{roofHeight:1},{roofShape:'gabled'},{tags:{'roof:material':'tile'}},{tags:{amenity:'school'}},{tags:{'addr:street':'other'}},{tags:{access:'private'}},{holes:[[]]},{minHeight:2},{h:3}])assert.equal(centralAnonymousRoofEligible({...b,...x},ch),false);
 assert.equal(centralAnonymousRoofEligible(b,{id:'blloku'}),false);assert.equal(centralAnonymousRoofEligible(null,ch),false);
 const mark=sourceShell(b);mark.attributes.bllokuFrontage.setX(0,1);assert.equal(partitionCentralAnonymousRoof(T,mark),null);
 const indexed=sourceShell(b);indexed.setIndex(Array.from({length:indexed.attributes.position.count},(_,i)=>i));assert.equal(partitionCentralAnonymousRoof(T,indexed),null);
 const malformed=sourceShell(b);malformed.deleteAttribute('uv');assert.equal(partitionCentralAnonymousRoof(T,malformed),null);
 mark.dispose();indexed.dispose();malformed.dispose();
});
test('one global existing rough concrete batch, explicit source owner/LOD guards, no window or geometry placement changes',()=>{
 assert.match(host,/!dedicated&&!cladding&&!DETAIL_IDS.has\(b.id\)&&!AGED_HOUSING_IDS.has\(String\(b.id\)\)/);
 assert.match(host,/!INSTITUTION_BUILDING_IDS.has\(String\(b.id\)\)&&!REAL_STOREFRONT_BUILDING_IDS.has\(String\(b.id\)\)/);
 assert.match(host,/!DEDICATED_ACCESS_BUILDING_IDS.has\(String\(b.id\)\)&&centralAnonymousRoofEligible\(b,archetype\)/);
 assert.match(host,/if\(cap\)\{buckets.get\(key\)!\.geos\[paletteIndex\]\.push\(cap.shell\);anonymousRoofGeos.push\(cap.roof\);geo.dispose\(\);\}/);
 assert.match(host,/if\(anonymousRoofGeos.length\)\{\s+const roofs=this.surfaceMaterials.create\('rough_concrete',0xb9b7af\);\s+const mesh=this.merged\(anonymousRoofGeos,roofs\);if\(mesh\)mesh.castShadow=true;/);
 assert.equal((host.match(/this.merged\(anonymousRoofGeos,roofs\)/g)||[]).length,1);
 assert.match(host,/this.merged\(\s*windowGeos,\s*upperGlass\(\)/);
});
