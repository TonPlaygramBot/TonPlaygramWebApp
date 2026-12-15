import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centralArchitecture} from '../webapp/src/games/tirana-city-source/CentralArchitecture.ts';
import {REFERENCE_BUILDINGS} from '../webapp/src/games/tirana-city-source/profiles.mjs';
import {facadeEdges,segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';
import {distanceToPolygon,containsPoint} from '../webapp/src/games/tirana-landmarks/nativeLocations.mjs';
import {MAPPED_PARKS} from '../webapp/src/games/tirana-environment/mappedAmenitiesCore.mjs';
import {gardenBedCentres} from '../webapp/src/games/tirana-environment/etcCorridor.mjs';
import {PARK_FITTINGS} from '../webapp/src/games/tirana-environment/parkFittings.mjs';

function inspect(id,height){
  const building=WORLD.buildings.find(b=>b.id===id),profile=REFERENCE_BUILDINGS[id];
  const edges=facadeEdges(building.p),points=[],colours=new Set();
  assert.equal(centralArchitecture(profile,edges,height??profile.height,(colour,g)=>{
    colours.add(colour);
    const {position,normal,uv}=g.attributes;
    assert.equal(uv.count,position.count);
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.99);
      const p=[position.getX(i),position.getY(i),position.getZ(i)];
      assert.ok(p.every(Number.isFinite));
      points.push([...p,colour]);
    }
    g.dispose();
  }),true);
  assert.ok(colours.size<=5);
  return {edges,points,triangles:points.length/3};
}

test('Downtown One keeps the narrow sides and the shop level clear of the raised map',()=>{
  const {edges,points,triangles}=inspect('1255594721',140);
  assert.ok(triangles<6000);
  assert.ok(points.every(([,y])=>y>=0&&y<=140));
  for(const e of edges){
    const out=points.map(([x,y,z])=>[(x-e.x)*e.nx+(z-e.z)*e.nz,y]);
    const deep=out.filter(([d])=>d>.35);
    if(e.length<40)assert.equal(deep.length,0);
    else {
      assert.ok(deep.length>0);
      assert.ok(deep.every(([d,y])=>y>21&&y<119&&d<=3.71));
      assert.equal(deep.some(([d])=>d>3.5),e.nz<0);
    }
  }
});

test('the two ETC balcony stacks project above the gallery signs and the curved eaves meet',()=>{
  const {points,edges,triangles}=inspect('535208028');
  assert.ok(triangles<6400);
  const wings=edges.filter(e=>e.nz<-.9&&e.length>14&&e.length<16);
  assert.equal(wings.length,2);
  for(const e of wings){
    const rails=points.filter(([x,y,z])=>y>8&&Math.abs((x-e.x)*e.nx+(z-e.z)*e.nz-1.28)<.001);
    assert.equal(new Set(rails.map(([,y])=>y)).size,26);
  }
  // With continuous top and bottom strips, each interior mitre shares
  // identical outer vertices between two neighbouring arcs.
  const joints=new Map();
  for(const [x,y,z] of points)if(y>56&&x<314){
    const key=x+','+z;
    joints.set(key,(joints.get(key)??0)+1);
  }
  assert.ok([...joints.values()].filter(n=>n>=6).length>=9);
});

test('7 Xhuxhat uses a single-level visual shell, retaining the mapped building and park',()=>{
  const {points,triangles}=inspect('1092201694');
  assert.ok(triangles<300);
  assert.ok(points.every(([,y])=>y>=-.001&&y<4));
  assert.ok(points.some(([,y,,c])=>y>3.8&&c===0xe7ad27));
  const {ring}=MAPPED_PARKS.find(p=>p.id==='way/713797728');
  const beds=gardenBedCentres(MAPPED_PARKS,WORLD.buildings,()=>false);
  assert.equal(beds.length,6);
  assert.deepEqual(gardenBedCentres(MAPPED_PARKS,WORLD.buildings,()=>true),[]);
  assert.deepEqual(gardenBedCentres([],WORLD.buildings,()=>false),[]);
  assert.deepEqual(gardenBedCentres(MAPPED_PARKS,[],()=>false),[]);
  const [,bx,bz,,br]=PARK_FITTINGS.find(([way])=>way===713797728);
  for(const [x,z] of beds){
    assert.ok(containsPoint(x,z,ring));
    assert.ok(Math.hypot(x-bx,z-bz)>3.15+br);
    for(const b of WORLD.buildings)assert.ok(distanceToPolygon(x,z,b.p)>3.15,b.id);
    for(const r of WORLD.roads)assert.ok(segmentDistance(x,z,r.a,r.b)>3.15+r.w/2,r.name);
  }
});
