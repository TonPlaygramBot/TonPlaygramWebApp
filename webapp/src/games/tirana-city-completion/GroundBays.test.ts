import {test,expect} from 'vitest';
import * as T from 'three';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {MappedBuildingCells} from '../tirana-neighbourhood/MappedBuildingCells';
import {appendBuildingShell} from '../tirana-neighbourhood/buildingShell';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {facadeFinish,streetPaneCode} from '../tirana-neighbourhood/upperFacade';
import {UPPER_WALL,UPPER_ONLY,upperWallEligible,streetLevelFit} from '../tirana-neighbourhood/upperWallFinish';
import {wallWindowProjection,regionalWindowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {facadeModules} from './facadeCore.mjs';
import {GroundBays,streetOpenings} from './GroundBays';

const block=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='449516371')!;
const door=facadeModules(block,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay')!;

test('street glass shares the projected grid, including after a change in detail',()=>{
  const rows=windowRows(block),style=cityFacadeCharacter(block),finish=facadeFinish(block,style,rows[0]);
  const expected=facadeEdges(block.p).flatMap(e=>{
    const {columns}=regionalWindowBayDimensions(e.length,style);
    return Array.from({length:columns},(_,i)=>streetPaneCode(finish,i));
  });
  expect(Math.min(...expected)).toBeGreaterThan(0);expect(Math.max(...expected)).toBeLessThan(32);
  const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
  const cells=new MappedBuildingCells([block],wall,glass,false,false,true);
  const g=cells.build([block],true);
  const batch=g.children.find(p=>p.userData.windows) as T.Mesh;
  const values=Array.from(batch.geometry.getAttribute('cityBay').array);
  expect(values.filter((v,i)=>i%6===0&&v<32)).toEqual(expected);
  g.children.forEach(c=>{if(c instanceof T.Mesh)c.geometry.dispose();});
  cells.dispose();wall.dispose();glass.dispose();
  const flags:number[]=[];appendBuildingShell(block,[],[],flags,[]);
  expect(flags.some(f=>f>=UPPER_WALL && f<UPPER_ONLY)).toBe(true);
});

test('fixtures stay on existing panes, outside doorways, owned frontages and race ribbons',()=>{
  const bays=streetOpenings(block,door);
  expect(bays.length).toBeGreaterThan(5);
  expect(streetOpenings(block,door,()=>true)).toEqual([]);
  expect(streetOpenings({...block,tags:{...block.tags,shop:'tea'}},door)).toEqual([]);
  expect(streetOpenings({...block,p:[[1300,450],[1322,450],[1322,466],[1300,466]]},door)).toEqual([]);
  const edges=facadeEdges(block.p);
  for(const b of bays){
    expect(b.y).toBeCloseTo(buildingGround(block)+windowRows(block)[0].y,6);
    const radius=b.width*(b.style===0?1.055:.625);
    expect(Math.hypot(b.x-door.x,b.z-door.z)).toBeGreaterThanOrEqual(1.53+radius);
    expect(edges.some(e=>Math.abs((b.x-e.x)*e.nx+(b.z-e.z)*e.nz)<.0001 &&
      Math.abs((b.x-e.x)*e.ux+(b.z-e.z)*e.uz)+radius<=e.length*.5)).toBe(true);
  }
  const owned=NEIGHBOURHOOD.buildings.find(b=>upperWallEligible(b)&&!streetLevelFit(b))!;
  expect(streetOpenings(owned)).toEqual([]);
  const flags:number[]=[];appendBuildingShell(owned,[],[],flags,[]);
  expect(flags.some(f=>f>=UPPER_ONLY)).toBe(true);
  expect(flags.some(f=>f>=UPPER_WALL&&f<UPPER_ONLY)).toBe(false);
});

test('three instanced designs remain finite and bounded in both quality profiles',()=>{
  const group=new T.Group(),bays=new GroundBays(group);
  const meshes=group.children as T.InstancedMesh[];
  expect(meshes).toHaveLength(3);
  const origin={x:0,z:0};
  const candidates=Array.from({length:125},(_,i)=>({x:i*.1,y:1.6,z:0,yaw:.41,width:1.5,height:1.6,style:i%3}));
  for(const battery of [false,true]){
    bays.update(candidates.slice().reverse(),origin,battery);
    for(const m of meshes){
      expect(m.count).toBe(battery?7:24);
      const pos=m.geometry.getAttribute('position');
      expect(pos.count/3).toBeLessThan(215);
      expect(Array.from(m.geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true);
      m.geometry.computeBoundingBox();
      expect(m.geometry.boundingBox!.min.z).toBeGreaterThanOrEqual(0);
      expect(m.geometry.boundingBox!.max.z).toBeLessThan(.26);
    }
  }
  bays.update(candidates,{x:500,z:500},false);
  expect(meshes.every(m=>!m.visible&&!m.count)).toBe(true);
  let released=0;
  meshes.forEach(m=>m.geometry.addEventListener('dispose',()=>released++));
  bays.dispose();expect(released).toBe(3);
  expect(group.children).toHaveLength(0);
});

test('count source coverage and retain separately authored bases',()=>{
  const zones=new Set<string>(),streets=new Set<string>(),models=[0,0,0];
  let walls=0,openings=0,close=0,projected=0,physical=0;
  for(const b of NEIGHBOURHOOD.buildings){
    if(!upperWallEligible(b)||!streetLevelFit(b))continue;
    const rows=windowRows(b),style=cityFacadeCharacter(b);
    if(rows.length<2||!(facadeFinish(b,style,rows[0])&16))continue;
    let count=0;
    for(const e of facadeEdges(b.p)){
      const span=wallWindowProjection(b,rows,e.length,style,true,true);
      if(!span)continue;
      count+=span.columns;
      close+=regionalWindowBayDimensions(e.length,style).columns;
    }
    if(!count)continue;
    const module=facadeModules(b,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay');
    const bays=streetOpenings(b,module);
    if(bays.length)physical++;
    for(const p of bays)models[p.style]++;
    openings+=bays.length;walls++;projected+=count;
    const street=b.tags?.['addr:street'];if(street)streets.add(street);
    const ring:number[][]=b.p;
    const x=ring.reduce((n,p)=>n+p[0]/ring.length,0),z=ring.reduce((n,p)=>n+p[1]/ring.length,0);
    zones.add(Math.floor(x/960)+':'+Math.floor(z/960));
  }
  console.log({walls,projected,close,physical,openings,models,zones:zones.size,streets:streets.size});
  // The map has 1,813 eligible multi-storey buildings. Existing regional
  // or yard kits claim 1,314 of their bases. Keep the remaining streets.
  expect(walls).toBeGreaterThanOrEqual(499);expect(openings).toBeGreaterThan(9000);
  expect(zones.size).toBeGreaterThanOrEqual(36);expect(streets.size).toBeGreaterThanOrEqual(40);
  expect(openings).toBeLessThan(close);expect(close).toBeLessThan(projected);
},25000);
