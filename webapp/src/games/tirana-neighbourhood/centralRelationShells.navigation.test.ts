import {expect,test} from 'vitest';
import * as T from 'three';
import {CENTRAL_RELATION_SHELLS as shells} from '../tirana-city-source/centralRelationShells.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';
import {appendBuildingShell,shellGeometry} from './buildingShell';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {windowRows} from './buildingAppearance';

const probes=[
 {roof:[253,-248],court:[236,-242]},
 {roof:[275,-205],court:[256,-196]},
 {roof:[232,190]},
 {roof:[409,701],court:[392,699]}
];

test('three courtyards stay open at both detail levels and the occupied roof has the mapped floor count',()=>{
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells(shells,wall,glass,false,false,true);
 try{
  for(const [i,b] of shells.entries()){
   const pos:number[]=[],colors:number[]=[],facades:number[]=[],packed:number[]=[];
   appendBuildingShell(b,pos,colors,facades,packed);
   const far=new T.Mesh(shellGeometry(pos,colors,facades,packed),wall);
   const near=cells.build([b]);
   try{
    expect(windowRows(b)).toHaveLength(b.levels-1);
    function intersections(root:T.Object3D,[x,z]:number[]){
     const ray=new T.Raycaster(new T.Vector3(x,50,z),new T.Vector3(0,-1,0));
     return ray.intersectObject(root,true);
    }
    for(const root of [near,far]){
     const {roof,court}=probes[i];
     if(court)expect(intersections(root,court),b.id).toHaveLength(0);
     const hits=intersections(root,roof).filter(hit=>hit.object instanceof T.Mesh&&hit.object.material===wall);
     expect(hits.length,b.id).toBeGreaterThan(0);
     expect(hits[0].point.y).toBeCloseTo(buildingGround(b)+b.h,4);
    }
   }finally{
    far.geometry.dispose();
    near.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
   }
  }
 }finally{
  cells.dispose();
  wall.dispose();
  glass.dispose();
 }
});
