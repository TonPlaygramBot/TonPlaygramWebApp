// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {applyWindowLighting} from '../tirana-environment/windowLighting';
import {AgedHousingLayer} from './AgedHousingLayer';
import {HousingMetal} from './housingMetal';
import {AGED_HOUSING} from './housingRegistry.mjs';
import {facadeEdges} from './sourceCore.mjs';

it('keeps the louvres inside the casing and replaces three boxes in the same steel batch',()=>{
  const e=facadeEdges([[0,0],[4,0],[4,7],[0,7]])[0];
  const metal=new HousingMetal();
  metal.grille(e,2,5,36);
  const g=metal.geometry();
  g.computeBoundingBox();
  const {min,max}=g.boundingBox!;
  expect(min.x).toBeGreaterThan(2-.36);
  expect(max.x).toBeLessThan(2+.36);
  expect(min.y).toBeGreaterThan(5-.24);
  expect(max.y).toBeLessThan(5+.24);
  expect(Math.abs(min.z)).toBeLessThan(.51);
  expect(Math.abs(max.z)).toBeGreaterThan(.48);
  expect(g.attributes.position.count/3+12).toBeLessThanOrEqual(3*12+10);
  g.dispose();
});

it('fits both wall windings, glazed and open rails within the original triangle budget',()=>{
  const footprint=[[10,0],[0,10],[10,20],[20,10]];
  for(const ring of [footprint,footprint.slice().reverse()]){
    const e=facadeEdges(ring)[0];
    for(const enclosed of [true,false])for(const stack of [0,1,2]){
      const rails=new HousingMetal();
      rails.balcony(e,e.length/2,4,1.95,stack,enclosed);
      const g=rails.geometry();
      const {position,normal,color}=g.attributes;
      expect(position.count/3).toBeLessThanOrEqual(6*12);
      expect(color.normalized).toBe(true);
      expect(position.count).toBe(color.count);
      expect(normal.getX(0)*e.nx+normal.getZ(0)*e.nz).toBeCloseTo(1);
      for(let i=0;i<position.count;i++){
        const dx=position.getX(i)-e.x,dz=position.getZ(i)-e.z;
        const depth=dx*e.nx+dz*e.nz;
        expect(Math.abs(dx*e.ux+dz*e.uz)).toBeLessThan(.976);
        expect(depth).toBeGreaterThan(.529);
        expect(depth).toBeLessThan(1.08);
        expect(position.getY(i)).toBeGreaterThanOrEqual(4);
        expect(position.getY(i)).toBeLessThan(enclosed?5.74:4.93);
      }
      g.dispose();
    }
  }
});

it('uses one outward room per residential upper bay in both city profiles with the existing five draws',()=>{
  const b=AGED_HOUSING.find(host=>String(host.id)==='449528535');
  const codes=[];
  for(const battery of [true,false]){
    const layer=new AgedHousingLayer([b],false,battery?()=>true:undefined);
    try{
      layer.update(0,b,battery);
      const model=layer.group.children[0];
      expect(model.children).toHaveLength(5);
      expect(model.userData.balconyRails).toBeGreaterThan(0);
      const glass=model.children[2] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      const {cityBay,position}=glass.geometry.attributes;
      const rooms=[];
      for(let i=0;i<cityBay.count;i++){
        const code=cityBay.getX(i);
        if(!code)continue;
        expect(position.getY(i)).toBeGreaterThan(3.9);
        rooms.push(code);
      }
      expect(rooms).toHaveLength(6*(model.userData.windows-model.userData.rows[0].windows));
      expect(new Set(rooms).size).toBeGreaterThan(10);
      codes.push(rooms);
      const m=glass.material;
      applyWindowLighting(m);
      const shader={...T.ShaderLib.standard};
      m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer);
      expect(shader.vertexShader).toContain('vTiranaPane=vec3(uv,cityBay)');
      expect(shader.vertexShader).not.toContain('mat3(instanceMatrix)');
      expect(shader.fragmentShader).toContain('vec4 apartmentInterior');
      expect(shader.fragmentShader).toContain('#ifdef TIRANA_UPPER_PANES');
    }finally{layer.dispose();}
  }
  expect(codes[0]).toEqual(codes[1]);
});
