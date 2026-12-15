import test from 'node:test';
import assert from 'node:assert/strict';
import {streetIndex,streetLabels,streetPoint,selectedPath,placeIndex,selectedStreet,atlasResults}
  from '../webapp/src/games/tirana-city-source/streetAtlas.mjs';
import {readFavorites,writeFavorites} from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {NAME_REVISIONS} from '../webapp/src/games/tirana-street-detail/nameRevisions.mjs';
import {nearbyStreet} from '../webapp/src/games/tiranastreets/map/playerLocation.mjs';
import {streetJunctions} from '../webapp/src/games/tiranastreets/map/streetJunctions.mjs';

const road=(name,a,b,props={})=>({a,b,name,w:8,walk:false,...props});
const sample={bounds:[0,0,500,500],origin:WORLD.origin,roads:[
  road('Rruga e Dibrës',[22,70],[170,70]),
  road('Rruga e Dibres',[190,70],[320,70]),
  road('Rruga e Dibrës',[80,50],[100,30],{access:'private'}),
  road('Rruga pa dalje',[10,50],[60,50],{access:'no'}),
  road('Tuneli',[10,50],[70,50],{tunnel:true}),
  road('Jashtë',[30,-1],[30,-2]),road('Pikë',[70,70],[70,70]),
  road('Bulevardi i Ri',[180,450],[180,200]),
  road('Sheshi Skënderbej',[270,170],[270,240]),
]};
const index=streetIndex(sample);
const street=index.keys.get('Rruga e Dibrës');
test('street lookup groups orthographic variants without crossing gaps or inaccessible segments',()=>{
  assert.equal(index,streetIndex(sample));
  assert.equal(index.names.size,3);
  assert.equal(street,index.keys.get('Rruga e Dibres'));
  assert.equal(selectedPath(street),'M22,70L170,70M190,70L320,70');
  assert.equal(streetPoint(street,{x:80,z:50}).z,70);
  assert.equal(streetPoint(street,{x:181,z:70}).x,190);
  assert.equal(streetPoint(street,{x:179,z:70}).x,170);
});
test('pins on the same road have stable separate identities across save, rename and reload',()=>{
  const pts=[35,290].map(x=>streetPoint(street,{x,z:91}));
  let data;
  const storage={setItem:(k,v)=>{data=v;},getItem:()=>data};
  assert.notEqual(pts[0].id,pts[1].id);
  assert.ok(writeFavorites(storage,[{...pts[0],name:'My stop'},pts[1]],sample));
  const saved=readFavorites(storage,sample);
  assert.equal(saved.length,2);
  assert.equal(selectedStreet(index,saved[0]),street);
  assert.equal(saved[0].name,'My stop');
  assert.equal(selectedStreet(index,{id:'place:2'}),undefined);
});
test('revised sign names stay on their source edges in labels, junctions, player location and older favourites',()=>{
  const [x,z,bx,bz,old,next,way,,nodeA,nodeB]=NAME_REVISIONS.find(r=>r[5]==='Rruga Musa Karapici');
  const changed=road(old,[x,z],[bx,bz],{way,nodeA,nodeB});
  const unchanged=road(old,[x-50,z],[x,z],{nodeB:nodeA});
  const other=road('Cross',[bx,bz],[bx+45,bz],{nodeA:nodeB});
  const world={bounds:[x-200,z-220,x+200,z+220],origin:WORLD.origin,roads:[changed,unchanged,other]};
  const atlas=streetIndex(world),corrected=atlas.keys.get(next),original=atlas.keys.get(old);
  assert.deepEqual(corrected.segments,[changed]);
  assert.deepEqual(original.segments,[unchanged]);
  assert.equal(changed.name,old);
  assert.equal(streetJunctions(atlas,atlas.keys.get('Cross'),()=>world.roads)[0].streets[0],corrected);
  const anchor={x:(x+bx)/2,z:(z+bz)/2};
  assert.equal(nearbyStreet([changed],anchor).name,next);
  assert.equal(streetLabels(atlas,[changed],{x:x-180,z:z-280,w:360,h:800},360)[0].name,next);
  const pin={...anchor,name:'My corner',id:original.key+'@'+anchor.x+','+anchor.z};
  let data;
  const storage={setItem:(k,v)=>{data=v;},getItem:()=>data};
  assert.ok(writeFavorites(storage,[pin],world));
  const [saved]=readFavorites(storage,world);
  assert.equal(selectedStreet(atlas,saved),corrected);
  assert.equal(saved.name,pin.name);
  assert.equal(saved.id,pin.id);
  assert.equal(selectedStreet(atlas,{...pin,x,z}),original);
  assert.equal(selectedStreet(atlas,{...pin,x:x-10,z}),original);
});
test('exact road names rank before businesses and personal favourites do not leak global results',()=>{
  const anchor={x:0,z:60};
  const places=placeIndex([{x:88,z:42,name:'Dibrës Café'},{x:12,z:0,name:'ATM · Blloku'}]);
  assert.equal(atlasResults(index,places,'rr. dibres',anchor)[0].name,street.name);
  assert.equal(atlasResults(index,places,'SH. skenderbej',anchor)[0].name,'Sheshi Skënderbej');
  assert.equal(atlasResults(index,places,'blv. i ri',anchor)[0].name,'Bulevardi i Ri');
  assert.equal(atlasResults(index,places,'bankomat',anchor)[0].name,'ATM · Blloku');
  assert.equal(atlasResults(index,places,'dibres',anchor,1).length,1);
  assert.deepEqual(atlasResults(null,places,'Dibrës',anchor),[places[0].point]);
});
test('labels clear the player, screen controls and other names on portrait screens',()=>{
  for(const width of [360,390,430]){
    const view={x:0,z:0,w:width,h:520};
    const labels=streetLabels(index,sample.roads,view,width,[{x:96,z:70}]);
    assert.equal(new Set(labels.map(p=>p.name)).size,labels.length);
    assert.ok(labels.length>0);
    for(const {rotation,box:b,x,z} of labels){
      assert.ok(Math.abs(rotation)<=90);
      assert.ok(b.x0>=4&&b.x1<=width-4&&b.z0>=5&&b.z1<=515);
      assert.ok(Math.hypot(x-96,z-70)>15);
      for(const {box:c} of labels)if(c!==b)assert.ok(b.x1<=c.x0||c.x1<=b.x0||b.z1<=c.z0||c.z1<=b.z0);
    }
    assert.deepEqual(streetLabels(index,sample.roads,{...view,w:3400},width),[]);
  }
});
test('both actual worlds expose the same named street network and local spelling variants',async()=>{
  const {WORLD:racing}=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  const origin={x:55,z:520};
  const career=streetIndex(WORLD);
  const race=streetIndex(racing);
  assert.deepEqual([...race.names.keys()].sort(),[...career.names.keys()].sort());
  assert.ok(career.names.size>1500);
  for(const atlas of [career,race]){
    for(const name of ['Rruga Ramazan Zakja','Rruga Adriatik Isakaj','Rruga Tomor Malasi','Rruga Musa Karapici']){
      const match=atlasResults(atlas,[],name,origin)[0];
      assert.equal(match.name,name);
      const street=selectedStreet(atlas,match);
      assert.ok(street.segments.some(s=>s.name!==name));
      assert.equal(nearbyStreet(street.segments,match).name,name);
    }
  }
  for(const query of ['myslym shyri','rr elbasanit','rr kavajes','Hoxha Tahsim','Ali Demi','blv deshmoret e kombit']){
    const p=atlasResults(career,[],query,origin)[0];
    assert.ok(p?.available,query);
    assert.ok(selectedStreet(career,p).segments.some(({a,b})=>{
      const d=(x,z)=>Math.hypot(x-p.x,z-p.z);
      return Math.abs(d(...a)+d(...b)-Math.hypot(a[0]-b[0],a[1]-b[1]))<1e-6;
    }));
    assert.deepEqual(atlasResults(race,[],query,origin)[0],p);
  }
  console.log('Street atlas',career.names.size,'names,',Array.from(career.names.values()).reduce((n,r)=>n+r.segments.length,0),'segments');
});
