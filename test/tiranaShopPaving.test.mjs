import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SHOP_PAVING} from '../webapp/src/games/tirana-street-life/shopPavingData.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {bounds,inside,spatialIndex,distance} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {roadBendCaps,roadRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

test('frontages cover both sides of the centre and meet the chosen pedestrian edge',()=>{
 assert.ok(SHOP_PAVING.length>1500);
 for(const [x,z] of [[342,-150],[-262,234],[-1213,414],[-347,624]]){
  assert.ok(SHOP_PAVING.some(([h,k])=>Math.hypot(h-x,k-z)<65));
 }
 let wells=0;
 for(const [x,z,yaw,d,slope,high,patches] of SHOP_PAVING){
  assert.ok([x,z,yaw,d,slope,high].every(Number.isFinite)&&d>.27&&d<=9);
  assert.ok(high===0||high===1);
  const s=Math.sin(yaw),c=Math.cos(yaw);
  for(const [p,holes,t] of patches){
   assert.ok(p.length>=6&&p.length<=64&&p.length%2===0&&t.length%3===0);
   assert.ok(t.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/2));
   assert.ok(holes.every((i,k)=>i>=(holes[k-1]??0)+3&&i<=p.length/2-3));
   wells+=holes.length;
   let along=0;
   for(let i=0;i<p.length;i+=2){
    const u=(p[i]*c-p[i+1]*s)*.001,v=(p[i]*s+p[i+1]*c)*.001;
    assert.ok(v>=-.163&&v<=d-u*slope+.005);
    if(Math.abs(v-(d-u*slope))<.005)along++;
   }
   assert.ok(along>=2);
  }
 }
 assert.ok(wells>10);
});

test('paving triangles face upward and remain outside roads, parks, water and parking',()=>{
 const caps=roadBendCaps(WORLD.roads);
 const rings=[
  ...WORLD.roads.filter(r=>!r.tunnel&&!r.walk).map(r=>roadRing(r,r.w,.06,caps)).filter(Boolean),
  ...WORLD.parks,...WORLD.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))
 ].map(p=>({p}));
 rings.push(...CITY_COMPLETION.greenAreas,...CITY_COMPLETION.parking);
 const masks=spatialIndex(rings,v=>bounds(v.p),32);
 for(const [x,z,,,,,patches] of SHOP_PAVING){
  const near=masks(x,z,15);
  for(const [p,,tris] of patches){
   for(let i=0;i<tris.length;i+=3){
    const a=2*tris[i],b=2*tris[i+1],c=2*tris[i+2];
    assert.ok((p[b]-p[a])*(p[c+1]-p[a+1])>(p[b+1]-p[a+1])*(p[c]-p[a]));
    const h=x+(p[a]+p[b]+p[c])/3000,k=z+(p[a+1]+p[b+1]+p[c+1])/3000;
    for(const {p:ring,holes} of near){
     if(!inside(h,k,ring,holes))continue;
     // Both the emitted origin and the offsets are rounded to millimetres.
     assert.ok([ring,...(holes??[])].some(r=>r.some((v,j)=>distance([h,k],v,r[(j+1)%r.length])<.002)),[x,z].join(','));
    }
   }
  }
 }
});
