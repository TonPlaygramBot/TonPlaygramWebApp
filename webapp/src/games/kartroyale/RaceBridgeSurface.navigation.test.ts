// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {UrbanRoadCells} from '../tirana-neighbourhood/UrbanRoadCells';
import {InfrastructureLayer} from '../tirana-environment/InfrastructureLayer';
import {underRaceRibbon} from '../tirana-environment/raceBridgeBed';
import {trackSurface} from './tyreBarrierCore.mjs';
import {makeTrack} from './simulation.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';

it('keeps both streamed bridge layers under the wet racing surface only on the circuit',()=>{
  const span=WORLD.roads.find(r=>r.bridge&&!r.walk&&r.a[0]===-111.68&&r.a[1]===433.91)!;
  const surface=trackSurface(makeTrack('tirana-gjollesha-lana'));
  const covers=(x:number,z:number)=>surface.clearance(x,z,.01)===0;
  expect(underRaceRibbon(span,covers)).toBe(true);
  expect(underRaceRibbon({...span,walk:true},covers)).toBe(false);
  expect(underRaceRibbon(span,(_,z)=>Math.abs(z-450)<4)).toBe(false);
  expect(underRaceRibbon(span,(_,z)=>Math.abs(z-450)>4)).toBe(false);

  const roads=new UrbanRoadCells(false),decks=new InfrastructureLayer(false);
  const x=(span.a[0]+span.b[0])/2,z=(span.a[1]+span.b[1])/2;
  const ray=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0));
  function height(group:T.Group){
    group.updateMatrixWorld(true);
    return ray.intersectObject(group,true)[0].point.y;
  }
  try{
    for(const clearance of [undefined,covers,undefined]){
      roads.raceCoverage=decks.raceCoverage=clearance;
      const district={key:'race-bridge',roads:[span],bounds:[],used:0,root:undefined as T.Group|undefined};
      [...roads['buildDistrict'](district)];
      const cell={x,z,roads:[span],used:0};
      const deck=decks['build'](cell);
      try{
        const roadTop=height(district.root!),slabTop=height(deck);
        expect(slabTop).toBeLessThan(roadTop);
        let edges=0;
        const matrix=new T.Matrix4();
        for(const mesh of deck.children){
          if(!(mesh instanceof T.InstancedMesh)||!mesh.material.userData.bridgeRepeat)continue;
          for(let i=0;i<mesh.count;i++){
            mesh.getMatrixAt(i,matrix);
            const m=matrix.elements;
            if(Math.abs(Math.hypot(m[0],m[2])-1.24)>.001)continue;
            expect(m[13]-m[5]/2).toBeCloseTo(slabTop);
            expect(m[13]+m[5]/2).toBeCloseTo(.24);
            edges++;
          }
        }
        expect(edges).toBe(2);
        if(clearance){
          expect(roadTop).toBeLessThan(ROAD_SURFACE_Y);
        }else{
          expect(roadTop).toBeCloseTo(.16);
          expect(slabTop).toBeCloseTo(.14);
        }
      }finally{
        roads['releaseDistrict'](district);
        decks['release']({...cell,object:deck});
      }
    }
  }finally{roads.dispose();decks.dispose();}
},60000);
