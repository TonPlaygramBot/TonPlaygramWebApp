// @vitest-environment node
import * as T from 'three';
import {expect,it} from 'vitest';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {RAILINGS} from '../tiranastreets/shared/landscape.mjs';
import {StaticCityView} from '../tiranastreets-november/street-career/StaticCityView';
import {InfrastructureLayer} from './InfrastructureLayer';

function matrices(mesh:T.InstancedMesh){
  return Array.from({length:mesh.count},(_,i)=>{
    const m=new T.Matrix4();
    mesh.getMatrixAt(i,m);
    return m.elements.join(',');
  });
}

it('crops the real Lana stream only during a Career draw, retaining relieved bank vertices and exact transforms',()=>{
  const layer=new InfrastructureLayer(false);
  const start=RAILINGS.reduce((a,b)=>Math.abs(b.x)<Math.abs(a.x)?b:a);
  const mesh=layer.group.getObjectByName('Lana bank safety railings') as T.InstancedMesh;
  const view=new StaticCityView();
  view.rails=layer;
  try{
    layer.update(start,0);
    const source=mesh.instanceMatrix.array,full=matrices(mesh);
    expect(full.length).toBeGreaterThan(40);
    const pos=mesh.geometry.getAttribute('position');
    for(const [width,height,sign] of [[390,844,1],[360,800,-1]]){
      const camera=new T.PerspectiveCamera(62,width/height,.08,500);
      camera.position.set(start.x,1.6,start.z);
      camera.lookAt(start.x+sign*25,1,start.z);
      const eye=view.select(camera,false);
      const visible=matrices(mesh);
      expect(visible.length).toBeGreaterThan(0);
      expect(visible.length).toBeLessThan(full.length*.75);
      expect(visible).toEqual(full.filter(m=>visible.includes(m)));
      const version=mesh.instanceMatrix.version;
      view.restore();
      expect(mesh.instanceMatrix.array).toBe(source);
      expect(matrices(mesh)).toEqual(full);
      // Check omitted instances against the actual profile after shader lift.
      const p=new T.Vector3(),m=new T.Matrix4();
      for(let i=0;i<full.length;i++){
        if(visible.includes(full[i]))continue;
        mesh.getMatrixAt(i,m);
        for(let j=0;j<pos.count;j++){
          p.fromBufferAttribute(pos,j).applyMatrix4(m);
          p.y+=cityAltitude(p.x,p.z);
          if(eye.containsPoint(p))throw new Error('Visible vertex lost on rail '+i);
        }
      }
      view.select(camera,false);
      expect(mesh.instanceMatrix.version).toBe(version);
      expect(matrices(mesh)).toEqual(visible);
      view.restore();
    }
    // No known shadow volume must retain every caster, even after cropping.
    view.select(new T.PerspectiveCamera(),true);
    expect(matrices(mesh)).toEqual(full);
  }finally{view.restore();layer.dispose();}
});

it('retains off-camera shadow casters and refreshes bounds on replacement and streaming changes',()=>{
  const layer=new InfrastructureLayer(false);
  const mesh=layer.group.getObjectByName('Lana bank safety railings') as T.InstancedMesh;
  const start=RAILINGS[0],original=mesh.geometry;
  const empty=new T.Frustum();
  empty.planes[0].setComponents(0,1,0,-10000);
  const sun=new T.Frustum();
  sun.planes[0].setComponents(1,0,0,-start.x+3);
  sun.planes[1].setComponents(-1,0,0,start.x+3);
  for(const plane of sun.planes.slice(2))plane.setComponents(0,1,0,10000);
  try{
    layer.update(start,0);
    const full=matrices(mesh);
    const atStart=full.find((_,i)=>Math.abs(mesh.instanceMatrix.array[i*16+12]-start.x)<.01);
    layer.selectRails(empty,true,sun);
    expect(matrices(mesh)).toContain(atStart);
    const narrow=mesh.count;
    expect(narrow).toBeLessThan(full.length);
    layer.restoreRails();
    layer.selectRails(empty,false);
    expect(mesh.visible).toBe(false);
    layer.restoreRails();
    expect(mesh.visible).toBe(true);
    // Simulate an async replacement with much wider bounds.
    mesh.geometry=new T.BoxGeometry(10000,2,10000);
    layer.selectRails(empty,true,sun);
    expect(mesh.count).toBeGreaterThan(narrow);
    layer.restoreRails();
    mesh.geometry.dispose();
    mesh.geometry=original;
    layer.update(RAILINGS[RAILINGS.length-1],1,true);
    const afterMove=matrices(mesh);
    expect(afterMove).not.toEqual(full);
    layer.selectRails(empty,true,sun);
    expect(mesh.visible).toBe(false);
    layer.restoreRails();
    expect(matrices(mesh)).toEqual(afterMove);
  }finally{layer.restoreRails();layer.dispose();}
});
