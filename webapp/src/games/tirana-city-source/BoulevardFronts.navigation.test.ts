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
    const dispose=vi.spyOn(cornice.geometry,'dispose');
    layer.dispose();layer.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(JSON.stringify(buildings)).toBe(before);
  }finally{
    layer.dispose();texture.mockRestore();canvas.mockRestore();
  }
});
