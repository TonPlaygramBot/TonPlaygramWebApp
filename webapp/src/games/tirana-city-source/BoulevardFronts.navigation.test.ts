// @vitest-environment jsdom
import * as T from 'three';
import {it,expect,vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {exteriorFrontage} from './entranceCore.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {landmarkBuildings} from './landmarkCatalog.mjs';

it('aligns the limestone frieze, curved hotel windows and assembly pediment to the retained buildings',()=>{
  const ids=new Set(['384505310','256162012','249185545']);
  const buildings=landmarkBuildings(WORLD).filter(b=>ids.has(b.id));
  const before=JSON.stringify(buildings);
  const edges=(id:string)=>facadeEdges(buildings.find(b=>b.id===id)!.p);
  const texture=vi.spyOn(T.TextureLoader.prototype,'load').mockReturnValue(new T.Texture());
  const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const layer=new ReferenceFacades(WORLD,ids);
  try{
    const count=(id:string,predicate:(x:number,y:number,z:number)=>boolean)=>{
      const site=layer.group.children.find(p=>p.userData.osmWay===id)!;
      let n=0;
      site.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        const p=o.geometry.getAttribute('position');
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
          if(!Number.isFinite(x+y+z))throw Error('Invalid facade vertex on '+id);
          if(predicate(x,y,z))n++;
        }
      });
      return n;
    };
    const prime=exteriorFrontage(edges('384505310'))!;
    const panel=prime.length*.70+11;
    const relief=count('384505310',(x,y,z)=>{
      const dx=x-prime.a[0],dz=z-prime.a[1];
      return y>6.8 && y<14.2 && Math.abs(dx*prime.ux+dz*prime.uz-panel)<2.85 &&
        dx*prime.nx+dz*prime.nz>.548;
    });
    expect(relief).toBeGreaterThan(500);
    const joints=count('384505310',(x,y,z)=>{
      const dx=x-prime.a[0],dz=z-prime.a[1];
      const depth=dx*prime.nx+dz*prime.nz;
      return y<14.4 && depth>.012 && depth<.015;
    });
    expect(joints).toBeGreaterThan(1900);

    const bow=edges('249185545').filter(e=>e.nx<-.25).sort((a,b)=>a.x-b.x)[0];
    const panes=count('249185545',(x,y,z)=>y>4.5 && y<13.65 &&
      Math.abs(Math.hypot(x-bow.x,z-bow.z)-1.878)<.0002);
    expect(panes).toBeGreaterThan(270);
    const cornice=layer.group.getObjectByName('Kuvendi · pediment and window surrounds') as T.Mesh;
    expect(cornice.parent!.name).toBe('Kuvendi: public plenary entrance');
    cornice.geometry.computeBoundingBox();
    const box=cornice.geometry.boundingBox!;
    expect(box.max.y).toBeGreaterThan(14);
    expect(box.max.z).toBeLessThan(1);
    expect(box.max.x-box.min.x).toBeLessThan(23.47);
    expect(cornice.geometry.index!.count/3).toBeLessThan(1900);
    const timber=cornice.geometry.attributes.position;
    let inlays=0;
    for(let i=0;i<timber.count;i++)if(timber.getZ(i)>.84&&timber.getY(i)<6.3)inlays++;
    expect(inlays).toBeGreaterThan(130);
    const dispose=vi.spyOn(cornice.geometry,'dispose');
    layer.dispose();layer.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(JSON.stringify(buildings)).toBe(before);
  }finally{
    layer.dispose();texture.mockRestore();canvas.mockRestore();
  }
});

it('keeps Bashkia’s curved portal separate from the ten shuttered bays and batches the full shell',()=>{
  const source=WORLD.buildings.find(b=>b.id==='175108137')!;
  const before=JSON.stringify(source);
  const front=facadeEdges(source.p).sort((a,b)=>b.length-a.length)[0];
  expect(front.nx).toBeLessThan(-.96);
  const layer=new ReferenceFacades(WORLD,new Set([source.id]));
  try{
    const building=layer.group.children.find(g=>g.userData.osmWay===source.id)!;
    const bays=new Set<number>(),ornaments=new Set<number>();
    let triangles=0,calls=0,corner=0;
    building.traverse(child=>{
      if(!(child instanceof T.Mesh))return;
      calls++;
      const {position,normal}=child.geometry.attributes;
      expect(position.count).toBe(normal.count);
      triangles+=position.count/3;
      const color=child.material.color.getHex();
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        if(!Number.isFinite(x+y+z)||y<-.001||y>source.h+.001)throw Error('Vertex outside the mapped City Hall height');
        const outward=(x-front.x)*front.nx+(z-front.z)*front.nz;
        const distance=(x-front.a[0])*front.ux+(z-front.a[1])*front.uz;
        if(color===0xb79043 && y<4 && Math.hypot(x-39.1,z+12.8)<2)corner++;
        if(distance<0||distance>front.length||outward<.1||outward>.46)continue;
        if(color===0xb79043&&y>7.8)ornaments.add(Math.round(10*distance/front.length));
        if(color===0x536945&&y>1.75&&y<4.02)bays.add(Math.floor(10*distance/front.length));
      }
    });
    // The projecting plinth used to clip the right door leaf where two
    // arcs meet. Both leaves should be visible at the plinth’s height.
    building.updateMatrixWorld(true);
    const view=new T.Vector3(.679,0,.736).normalize();
    for(const side of [-1,1]){
      const eye=new T.Vector3(39.1-side*.68*view.z,1.58,-12.8+side*.68*view.x)
        .addScaledVector(view,-3);
      const first=new T.Raycaster(eye,view).intersectObject(building,true)[0];
      expect([0x28434a,0x2d503e]).toContain((first.object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.color.getHex());
    }
    expect(bays.size).toBe(10);
    expect(ornaments.size).toBe(9);
    expect(corner).toBeGreaterThan(240);
    expect(calls).toBeLessThanOrEqual(8);
    expect(triangles).toBeLessThan(10000);
    expect(JSON.stringify(source)).toBe(before);
  }finally{layer.dispose();}
});
