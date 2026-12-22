// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {WORLD as COMMON} from '../tiranastreets/shared/world.mjs';
import {WORLD as ACTIVE} from '../tiranastreets-november/shared/world.mjs';
import {aliDemiSurfaces} from '../tiranastreets-november/shared/aliDemiRecreation.mjs';
import {GroundDetailLayer} from './GroundDetailLayer';

// Isolate the actual batched turf mesh from optional asynchronous textures,
// foliage and court meshes. Keep real world records, masks and triangulation.
vi.mock('./MedianPlanting',()=>({MedianPlanting:class{group=new T.Group();dispose(){}}}));
vi.mock('./MappedCourts',()=>({MappedCourts:class{group=new T.Group();dispose(){}},overCourt:()=>false}));
vi.mock('./ParkGroundCover',()=>({ParkGroundCover:class{group=new T.Group();add(){}retire(){}dispose(){}}}));
vi.mock('./parkAprons',()=>({overParkApron:()=>false}));

it('clips the active civilian city lawn mesh at its existing paved edge despite the copied road array',()=>{
  const recreation=aliDemiSurfaces(ACTIVE.origin);
  const world={...ACTIVE,parks:[...ACTIVE.parks,recreation.park],areas:[...ACTIVE.areas,recreation.skate,...recreation.pitches]};
  // A separate cityBase array intentionally shares the exact same source roads.
  expect(world.roads).not.toBe(COMMON.roads);
  expect(world.roads.length).toBe(COMMON.roads.length);
  expect(world.roads.every((road,i)=>road===COMMON.roads[i])).toBe(true);
  const textures=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
  const errors:string[]=[];
  let layer:GroundDetailLayer|undefined;
  try{
    layer=new GroundDetailLayer(world,{parkFinish:'leafy-lawn',useBasePaving:true},errors);
    const mesh=layer.group.getObjectByName('Tirana:clipped-park-surfaces') as T.Mesh;
    expect(mesh).toBeDefined();
    // The original active renderer covered this existing paved edge with one
    // turf triangle. The corrected geometry leaves the pavement uncovered.
    mesh.updateMatrixWorld(true);
    const ray=new T.Raycaster(new T.Vector3(68.39450073242188,10,778.3463134765625),new T.Vector3(0,-1,0));
    expect(ray.intersectObject(mesh)).toHaveLength(0);
    // Guard against disabling all turf: verify the exact approved active-world
    // triangulation and retained area, rather than merely the ray miss.
    const pos=mesh.geometry.getAttribute('position'),ix=mesh.geometry.index!;
    expect(ix.count/3).toBe(7060);
    let area=0;const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
    for(let i=0;i<ix.count;i+=3){
      a.fromBufferAttribute(pos,ix.getX(i));b.fromBufferAttribute(pos,ix.getX(i+1));c.fromBufferAttribute(pos,ix.getX(i+2));
      area+=new T.Triangle(a,b,c).getArea();
    }
    expect(area).toBeGreaterThan(145863);
    expect(area).toBeLessThan(145865);
    expect(errors.filter(error=>error.includes('Park pavement mask failed'))).toEqual([]);
  }finally{layer?.dispose();textures.mockRestore();}
},60000);
