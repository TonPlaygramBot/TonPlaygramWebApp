import assert from 'node:assert/strict';
import test from 'node:test';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {pointAlong, rayBox} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {traceShot} from '../webapp/src/games/tiranastreets-november/street-career/shotCore.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';

test('camera and projectile rays agree with exhaustive actor boxes up to the nearest cover', () => {
  const from = {x: 52.4, y: 1.6, z: -83};
  const world = {cast: (_, __, distance) => ({distance, kind: 'wall'})};
  for (let i = 0; i < 360; i++) {
    const angle = i*Math.PI/180;
    const d = {x: Math.sin(angle), y: i%5 === 0 ? 0.01 : 0, z: Math.cos(angle)};
    const range = i%3 === 0 ? 4 : 22;
    const actors = [22, 3, -5, 6, 6, 9, 10, 32, 7].map((t, id) => ({
      id, x: from.x + d.x*t + (id === 1 ? .3 : 0), z: from.z + d.z*t,
      y: id%2 ? 0 : undefined, health: 100
    }));
    let expected = null, distance = range;
    for (const actor of actors) {
      const {x, z, y = groundHeight(x,z)+.08} = actor;
      const t = rayBox(from, d, {min:{x:x-.3,y,z:z-.3}, max:{x:x+.3,y:y+1.76,z:z+.3}}, range);
      if (t !== null && t < distance) { expected = actor; distance = t; }
    }
    const {hit, target} = traceShot(world, from, d, range, [], actors);
    assert.equal(target, expected);
    assert.equal(hit.distance, distance);
    if (target) assert.deepEqual(hit.point, pointAlong(from, d, distance));
  }
});

test('nearby boarding and clearance share one fleet per query and read new traffic next time', () => {
  const car = (id,x) => ({id,x,z:-2,heading:0,speed:0,model:'city-car'});
  const state = {cars:[car('parked', -1.8)], traffic:[car('moving', 1.8)], units:[]};
  let reads = 0;
  const sim = {
    state, player:{x:0,z:0,index:0}, body:{grounded:true,yaw:0,pitch:0}, streetKitOnly:true,
    mission:{type:'free',stops:[]}, flight:{aircraft:[]},
    eye:()=>({x:0,y:groundHeight(0,0)+1.65,z:0}),
    cars(){reads++; return StreetSimulation.prototype.cars.call(this);},
    world:{clear:()=>true}, boardingDoor:()=>true,
    access:{candidates:()=>[]}, economy:{candidates:()=>[]}
  };
  const entries = () => StreetSimulation.prototype.candidates.call(sim).map((e) => e.targetId);
  assert.deepEqual(entries(), ['parked','moving']);
  assert.equal(reads,1);
  state.traffic[0] = car('new', 1.8);
  assert.deepEqual(entries(), ['parked','new']);
  assert.equal(reads,2);
});
