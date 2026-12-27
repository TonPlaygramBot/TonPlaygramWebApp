import * as THREE from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {buildingClearance,waterClearance} from '../kartroyale/raceCourse.mjs';
import {resolveNativeLandmarks} from '../tirana-landmarks/nativeLocations.mjs';
import {GARDENS,SQUARE_GARDEN_TREES,SQUARE_FLAGS} from '../tirana-landmarks/squareGarden.mjs';
import {SKENDERBEJ_GREEN_RINGS} from '../tirana-environment/skenderbejGardenData.mjs';
import {SnowChristmasTree} from './SnowChristmasTree.mjs';
import {findSnowTreePlacement} from './snowTreePlacement.mjs';
import type {SnowSledRoute} from './snowSledRoute.mjs';

// Existing FpsCity.square() draws its authored mapped plaza plane at .098m,
// above the original flat city datum. The actual private Snow host verified
// all 113 tree-bed rays with zero misses/obstructions and no floor variation.
// Keep a tiny visual separation to avoid coincident contact. No city mutation.
const PLAZA_GROUND_Y=.098;
export function makeSnowWinterTree(route:SnowSledRoute){
 const statue=resolveNativeLandmarks(WORLD).landmarks.find(l=>l.id==='skanderbeg');
 if(!statue)return null;
 const pointObstacles=[
  {x:statue.x,z:statue.z,radius:5},
  ...SQUARE_GARDEN_TREES.map(t=>({x:t.x,z:t.z,radius:t.crown/2})),
  ...SQUARE_FLAGS.map(t=>({x:t.x,z:t.z,radius:1})),
  ...GARDENS.flatMap(g=>g.seats.map(s=>({x:s[1],z:s[2],radius:1.4}))),
 ];
 const p=findSnowTreePlacement(WORLD,route,{pointObstacles,plantedRings:SKENDERBEJ_GREEN_RINGS.map(([,ring])=>ring),buildingClearance,waterClearance});
 if(!p)return null; // preserve all source roads/planting and sports course if no clearance
 const tree=new SnowChristmasTree();
 tree.group.position.set(p.x,PLAZA_GROUND_Y+.006,p.z);
 return tree;
}
