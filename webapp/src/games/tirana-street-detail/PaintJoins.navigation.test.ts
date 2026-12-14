import {expect,it} from 'vitest';
import * as T from 'three';
import {StreetDetailLayer} from './StreetDetailLayer';
import {paintBatches} from './PriorityStencils';
import {buildRoadDetails,type Decal} from './roadDetailCore.mjs';

it('shares actual instanced paint corners in the street, FPS and racing views and resets reused cap slots',()=>{
  const roads=[{a:[0,0],b:[20,0],name:'Street',w:6.2},{a:[20,0],b:[40,9],name:'Street',w:6.2}];
  const detail=buildRoadDetails({roads},{includePosts:false});
  const remote:Decal={kind:'edge',x:900,z:0,w:.11,d:3,yaw:0};
  for(const profile of ['street','fps','racing'] as const){
    const layer=new StreetDetailLayer({roads,buildings:[]},{...detail,decals:[...detail.decals,remote]},[],{profile});
    try{
      layer.update(0,{x:20,z:0},true);
      const mesh=layer.group.getObjectByName('Street paint:edge') as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
      const caps=mesh.geometry.getAttribute('paintCaps');
      const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
      mesh.material.onBeforeCompile(shader as Parameters<typeof mesh.material.onBeforeCompile>[0],{} as T.WebGLRenderer);
      expect(shader.vertexShader).toContain('attribute vec2 paintCaps');
      expect(shader.vertexShader.indexOf('transformed.z+=position.x')).toBeGreaterThan(-1);
      expect(shader.vertexShader.indexOf('transformed.z+=position.x')).toBeLessThan(shader.vertexShader.indexOf('vPaintMetres='));
      const point=(slot:number,side:number,end:boolean)=>{
        const matrix=new T.Matrix4();mesh.getMatrixAt(slot,matrix);
        const z=(end ? .5 : -.5)+side*(end?caps.getY(slot):caps.getX(slot));
        return new T.Vector3(side,0,z).applyMatrix4(matrix);
      };
      const ends:number[]=[],starts:number[]=[];
      for(let i=0;i<mesh.count;i++){
        if(caps.getX(i))starts.push(i);
        if(caps.getY(i))ends.push(i);
      }
      expect(starts.length).toBe(2);expect(ends.length).toBe(2);
      for(const i of ends){
        expect(starts.some(j=>[-.5,.5].every(sign=>point(i,sign,true).distanceTo(point(j,sign,false))<.00001))).toBe(true);
      }
      layer.update(1,{x:900,z:0},false);
      expect(mesh.count).toBe(1);
      expect(caps.getX(0)).toBe(0);expect(caps.getY(0)).toBe(0);
    }finally{layer.dispose();}
  }
});

it('race clearance considers the far corner of a skewed cycle marking',()=>{
  const p={kind:'cycle-bed',x:0,z:0,w:1.5,d:3,yaw:0,startSlope:.4,endSlope:.4};
  const batches=paintBatches([p],[],(_x,_z,radius)=>radius>1.8);
  expect(batches.has('cycle-bed')).toBe(false);
});
