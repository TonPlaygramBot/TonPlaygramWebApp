// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {ReferenceFacades} from './ReferenceFacades';
import {mahmutVrapi} from './MahmutVrapi';
import {facadeEdges} from './sourceCore.mjs';
import {WORLD as streets} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';

const id='473973388';
for(const [game,world] of [['Tirana 27',streets],['Racing',racing]] as const){
  it(game+' keeps the Pjetër Budi roof detail anchored to the actual hall',()=>{
    const site=world.buildings.find(b=>b.id===id)!;
    const view=new ReferenceFacades(world,new Set([id]));
    try{
      expect(site.h).toBeCloseTo(6.8);
      expect(site).toMatchObject({originalHeight:3.2});
      const hall=view.group.children[0];
      expect(hall.children.length).toBeLessThanOrEqual(5);
      const bounds=new T.Box3().setFromObject(hall);
      expect(bounds.max.y).toBeCloseTo(22.58);
      expect(bounds.min.y).toBeCloseTo(0);
      const height=(x:number,z:number)=>new T.Raycaster(new T.Vector3(x,32,z),new T.Vector3(0,-1,0))
        .intersectObject(hall,true)[0]?.point.y;
      expect(height(2982.86,741)).toBeGreaterThan(10);
      expect(height(2990.4,737.8)).toBeGreaterThan(19);
      const add=vi.fn();
      const shifted=site.p.map(([x,z])=>[x,z+.25]);
      expect(mahmutVrapi(shifted,facadeEdges(shifted),site.h,add)).toBe(false);
      expect(add).not.toHaveBeenCalled();
    }finally{view.dispose();}
  });
}

it('keeps the regional apartment kit off the hall and unfinished buildings while retaining its neighbours', async()=>{
  const {RegionalArchitecture}=await import('../tirana-regional-detail/RegionalArchitecture');
  const hall=streets.buildings.find(b=>b.id===id)!;
  const regular={...hall,id:'ordinary',tags:{building:'yes'}};
  const unfinished={...regular,id:'work',siteUnderConstruction:true};
  const layer=new RegionalArchitecture([hall,regular,unfinished]);
  try{
    expect(layer.group.userData.coverage).toEqual({'depo-ujit':1});
  }finally{layer.dispose();}
});
