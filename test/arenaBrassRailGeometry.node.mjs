import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { buildBowl } from '../webapp/src/games/shared/arenaBowl.js';

// Geometry-only verification uses an inert texture loader. Real browser QA
// separately exercises the original production textures and material shader.
const THREE={...T,TextureLoader:class{load(){return new T.Texture();}}};
const basePremiumTriangles=[3752,3758,3758,3756,3758,3760,3754,3762];
const genericTriangles=[2560,2566,2566,2564,2566,2568,2562,2570];
function bowl(game){
  const root=new T.Group();
  const venue=buildBowl(THREE,game,root,[1.42,2.84],1,false);
  return {root,venue,terraces:root.children.filter(mesh=>mesh.name.startsWith('Terrace'))};
}
for(const game of ['Pool Royale','Pool Royal','Snooker Royal'])test(game+' closed brass profile stays inside the established architecture budget',()=>{
  const {root,venue,terraces}=bowl(game),generic=bowl('Chess Royal');
  try {
    assert.equal(terraces.length,8);
    assert.equal(root.children.length,generic.root.children.length);
    assert.deepEqual(venue.seats,generic.venue.seats);
    assert.equal(venue.seats.length,240);
    for(const [i,mesh] of terraces.entries()){
      const {attributes,index}=mesh.geometry;
      assert.equal(index.count/3,basePremiumTriangles[i]+126);
      assert.equal(attributes.position.count,(basePremiumTriangles[i]+126)*2);
      for(const name of ['color','uv','arenaSeatDetail'])assert.equal(attributes[name].count,attributes.position.count);
      assert.ok(attributes.position.array.every(Number.isFinite));
      assert.ok(index.array.every(j=>j<attributes.position.count));
    }
  } finally {venue.dispose();generic.venue.dispose();}
});
test('generic board venue retains original terrace triangle count and no premium texture attribute',()=>{
  const {venue,terraces}=bowl('Chess Royal');
  try {
    assert.deepEqual(terraces.map(mesh=>mesh.geometry.index.count/3),genericTriangles);
    assert.ok(terraces.every(mesh=>!mesh.geometry.attributes.arenaSeatDetail));
  } finally {venue.dispose();}
});
