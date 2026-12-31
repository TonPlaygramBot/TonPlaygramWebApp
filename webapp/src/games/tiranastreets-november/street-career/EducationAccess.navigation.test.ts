// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD} from '../shared/world.mjs';
import {buildingAccessSites,entranceLabel} from '../shared/buildingAccess.mjs';
import {BuildingAccessVisuals} from './BuildingAccessVisuals';
import {BuildingAccessSimulation} from './BuildingAccessSimulation.mjs';
import type {StreetSimulation} from './StreetSimulation.mjs';

it('matches the Career plaque and action to the open ministry entrance without changing shared sites',()=>{
 const building=WORLD.buildings.find(b=>b.id==='356918582')!;
 const [site]=buildingAccessSites({buildings:[building]});
 const name=site.name,e=site.entrance;
 const title='HYR · Ministria e Arsimit dhe Sportit';
 expect(entranceLabel(site,true)).toBe(title);
 expect(entranceLabel(site)).toBe('HYR · '+name);
 expect(entranceLabel({...site,kind:'bank'},true)).toBe('HYR · '+name);
 const sim={player:{x:e.x,z:e.z},body:{grounded:true,y:e.y,interaction:'free'},streetKitOnly:true} as StreetSimulation;
 const access=new BuildingAccessSimulation(sim,[site]);
 expect(access.candidates().find(a=>a.kind==='access-enter')).toMatchObject({label:title,targetId:site.id+':access-enter'});

 const fillText=vi.fn();
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>({scale:vi.fn(),fillRect:vi.fn(),fillText})})});
 try{
  for(const career of [true,false]){
   const view=new BuildingAccessVisuals(new T.Scene(),undefined,[site],career);
   const sign=view.group.getObjectByName(title) as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
   const release=sign&&vi.spyOn(sign.material.map!,'dispose');
   try{
    expect(fillText).toHaveBeenCalledWith(career?title:'HYR · '+name,512,100,990);
    if(!career){expect(sign).toBeUndefined();continue;}
    expect(sign.isMesh).toBe(true);
    const normal=new T.Vector3(0,0,1).applyQuaternion(sign.quaternion);
    expect(normal.dot(new T.Vector3(e.nx,0,e.nz))).toBeCloseTo(1,6);
    view.group.updateMatrixWorld();
    for(const u of [-1.14,0,1.14]){
     const eye=new T.Vector3(e.x+u*e.ux,site.interiorY+1.6,e.z+u*e.uz).addScaledVector(normal,1);
     const ray=new T.Raycaster(eye,normal.clone().negate(),0,1.32);
     expect(ray.intersectObjects(sign.parent!.children.filter(o=>o instanceof T.Mesh))).toHaveLength(0);
    }
   }finally{view.dispose();fillText.mockClear();}
   if(release)expect(release).toHaveBeenCalledOnce();
  }
 }finally{vi.unstubAllGlobals();}
 expect(site.name).toBe(name);
},30000);
