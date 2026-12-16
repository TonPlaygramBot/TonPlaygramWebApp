// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {facadeEdges} from './sourceCore.mjs';
import {plazaExterior,toptaniExterior} from './ToptaniFronts';

type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
const mall='177186612',hotel='469424840';
for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(name+' places the two parking signs beside the correct source roads',()=>{
    const hosts=world.buildings.filter(b=>b.id===mall||b.id===hotel);
    const snapshot=JSON.stringify(hosts);
    const layer=new ReferenceFacades(world,new Set([mall,hotel]));
    const dispose:ReturnType<typeof vi.spyOn>[]=[];
    try{
      expect(layer.group.children).toHaveLength(2);
      for(const group of layer.group.children){
        const centre=group.userData.osmWay===mall;
        const parts=group.children as Mesh[];
        expect(parts.length).toBeLessThanOrEqual(9);
        expect(parts.filter(m=>m.material.color.getHex()===0x1c467f)).toHaveLength(1);
        const board=parts.find(m=>m.material.color.getHex()===0x1c467f)!;
        const p=new T.Box3().setFromObject(board).getCenter(new T.Vector3());
        expect(p.y).toBeGreaterThan(2.25);
        expect(p.y).toBeLessThan(3.05);
        expect(Math.hypot(p.x-(centre?269.98:296.18),p.z-(centre?31.25:-4.11))).toBeLessThan(centre?.4:1.4);
        const mesh=parts.find(m=>m.material.color.getHex()===0x435c68)!;
        expect(mesh.material.userData.environmentWindow).toBe(true);
        const box=new T.Box3().setFromObject(group);
        expect(box.max.y).toBeCloseTo(centre?36:85);
        expect(box.min.y).toBeGreaterThanOrEqual(-.001);
        const triangles=parts.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0);
        expect(triangles).toBeLessThan(centre?11000:33000);
        for(const m of parts)dispose.push(vi.spyOn(m.geometry,'dispose'));
      }
      expect(JSON.stringify(hosts)).toBe(snapshot);
    }finally{layer.dispose();layer.dispose();}
    for(const spy of dispose)expect(spy).toHaveBeenCalledTimes(1);
  });
}

it('leaves both mapped Plaza lanes open at the portals and under the two lifted arms',()=>{
  const hotelBody=tirana.buildings.find(b=>b.id===hotel)!;
  const lanes=[[271.21,.56],[270.53,-2.47],[296.88,-2.16],[295.48,-6.06]];
  const distances=lanes.map(()=>Infinity);
  const colours=new Set<number>();
  plazaExterior(facadeEdges(hotelBody.p),hotelBody.h,(colour,g)=>{
    const p=g.getAttribute('position');
    for(let i=0;i<p.count;i++){
      if(p.getX(i)<265||p.getY(i)>2.05)continue;
      colours.add(colour);
      lanes.forEach(([x,z],k)=>distances[k]=Math.min(distances[k],Math.hypot(x-p.getX(i),z-p.getZ(i))));
    }
    g.dispose();
  },()=>{});
  expect(colours.has(0xc33730)).toBe(true);
  expect(Math.min(...distances)).toBeGreaterThan(1);
});

it('avoids detached signs when a replacement footprint does not match the OSM anchor',()=>{
  for(const make of [toptaniExterior,plazaExterior]){
    const colors=new Set<number>();
    make(facadeEdges([[0,0],[10,0],[10,10],[0,10]]),36,(c,g)=>{colors.add(c);g.dispose();},()=>{});
    expect(colors.has(0x1c467f)).toBe(false);
  }
});
