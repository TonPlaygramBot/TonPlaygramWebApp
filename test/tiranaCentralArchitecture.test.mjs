import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centralArchitecture} from '../webapp/src/games/tirana-city-source/CentralArchitecture.ts';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {REFERENCE_BUILDINGS} from '../webapp/src/games/tirana-city-source/profiles.mjs';
import {CITY_BUILDING_DATA} from '../webapp/src/games/tirana-city-source/cityBuildingData.mjs';
import {LANDMARK_DATA} from '../webapp/src/games/tirana-city-source/landmarkData.mjs';
import {buildNativeModel} from '../webapp/src/games/tirana-landmarks/nativeModels.mjs';

const source=[...CITY_BUILDING_DATA.buildings,...LANDMARK_DATA.buildings];
const sites=['535208028','469978008','236569963'];
function inspect(id){
  const building=source.find(b=>b.id===id), p=REFERENCE_BUILDINGS[id];
  const points=[],colours=new Set(),edges=facadeEdges(building.p);
  let triangles=0;
  assert.equal(centralArchitecture(p,edges,building.h,(colour,g)=>{
    colours.add(colour);
    const {position,normal,uv}=g.attributes;
    assert.equal(position.count,normal.count);
    assert.equal(position.count,uv.count);
    for(const data of [position,normal,uv])assert.ok(data.array.every(Number.isFinite));
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99);
      points.push([position.getX(i),position.getY(i),position.getZ(i),colour]);
    }
    triangles+=(g.index?.count??position.count)/3;
    g.dispose();
  }),true);
  return {building,points,colours,edges,triangles};
}

test('each exterior stays within the original mapped envelope plus shallow trim and uses bounded shared material batches',()=>{
  for(const id of sites){
    const {building,points,colours,triangles}=inspect(id);
    assert.ok(triangles<6400&&triangles>2000,id);
    assert.ok(colours.size<=7);
    for(const [axis,col] of [[0,0],[1,2]]){
      const projected=building.p.map(v=>v[axis]);
      const lo=Math.min(...projected)-2.02,hi=Math.max(...projected)+2.02;
      assert.ok(points.every(p=>p[col]>=lo&&p[col]<=hi));
    }
    assert.ok(points.every(p=>p[1]>=-.001));
  }
  const annex=REFERENCE_BUILDINGS['469978009'];
  assert.equal(centralArchitecture(annex,[],12,()=>assert.fail('annex must stay separate')),false);
});

test('ETC covers the short arc segments and leaves space for the gallery panel above the projecting entrance',()=>{
  const {points,edges}=inspect(sites[0]);
  const curve=edges.filter(e=>e.x<326&&e.nx<0&&e.length<2.3);
  assert.ok(curve.length>=10);
  for(const e of curve){
    const pointsByHeight=new Set(points.filter(([x,y,z,c])=>
      c===0x28434a&&y>5&&Math.hypot(x-e.x,z-e.z)<e.length/2+.15).map(p=>p[1]));
    assert.ok(pointsByHeight.size>=30);
  }
  const entrance=edges.find(e=>Math.hypot(e.x-341.61,e.z-398.16)<.1);
  const above=points.filter(([x,,z])=>Math.abs((x-entrance.x)*entrance.ux+(z-entrance.z)*entrance.uz)<6.2
    && (x-entrance.x)*entrance.nx+(z-entrance.z)*entrance.nz>1);
  assert.ok(above.some(p=>p[1]>4.6&&p[1]<5.1));
  assert.ok(!above.some(p=>p[1]>5.4&&p[1]<7.8));
});

test('cupola ribs surround the domed skylight and the cathedral has a west portal and a distinct drum',()=>{
  const {points:terrace,building}=inspect(sites[2]);
  const ribs=terrace.filter(([,y,,c])=>y>building.h&&c===REFERENCE_BUILDINGS[sites[2]].trim);
  assert.ok(ribs.length>800);
  const {points:cathedral}=inspect(sites[1]);
  assert.ok(cathedral.some(([x,y,,c])=>x< -141 && y>14 && c===0x345663));
  assert.ok(cathedral.filter(([,y,,c])=>y>19&&c===0x345663).length>700);
  assert.ok(Math.max(...cathedral.map(p=>p[1]))>34);
});

test('Et’hem Bey retains its silhouette and adds five open bays only at close range',()=>{
  const near=buildNativeModel('mosque','near'),far=buildNativeModel('mosque','far');
  assert.deepEqual(near.bounds,far.bounds);
  assert.equal(near.meshes.length,5);
  const tile=near.meshes.find(m=>m.material==='tile').positions;
  const arches=new Set();
  for(let i=0;i<tile.length;i+=3){
    const [x,y,z]=tile.slice(i,i+3);
    if(z===9.24&&y>5.3)arches.add(Math.floor((x+7)/2.8));
  }
  assert.equal(arches.size,5);
});
