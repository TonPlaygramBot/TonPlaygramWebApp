import {expect,it,vi} from 'vitest';
import * as T from 'three';
import clipping from 'polygon-clipping';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {UrbanRoadCells} from '../tirana-neighbourhood/UrbanRoadCells';
import {InfrastructureLayer} from './InfrastructureLayer';
import {reviewedBridgePavingFor} from './reviewedBridgePaving.mjs';
import {bounds,roadRing,signedArea} from './roadSurfaceCore.mjs';

it('both rendered sidewalk tops clear the asphalt and release their geometry',()=>{
  const roads=new UrbanRoadCells(false,true),decks=new InfrastructureLayer(false,undefined,true);
  const cut=reviewedBridgePavingFor(WORLD.roads,true);
  const streets=WORLD.roads.filter(r=>r.bridge&&!r.walk&&!r.tunnel).map(r=>roadRing(r)!);
  let tested=0;
  try{
    for(const path of WORLD.roads.filter(cut)){
      const masks=cut(path)!;
      const [x,z,X,Z]=bounds(roadRing(path)!);
      const hosts=streets.filter(s=>{
        const [a,b,A,B]=bounds(s);
        return A>x&&B>z&&a<X&&b<Z;
      });
      const district={key:'bridge-test',roads:[path],bounds:[],used:0,root:undefined as T.Group|undefined};
      [...roads['buildDistrict'](district)];
      const cell={x:path.a[0],z:path.a[1],roads:[path],used:0};
      const deck=decks['build'](cell);
      const released=vi.fn();
      for(const [root,extension] of [[district.root!, .06],[deck,0]] as const){
        const mesh=root.children.find(o=>o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)) as T.Mesh;
        const g=mesh.geometry,p=g.attributes.position,index=g.index!;
        if(root===deck)g.addEventListener('dispose',released);
        const original=roadRing(path,path.w,extension)!;
        const expected=clipping.difference([original] as any,...masks.map(m=>[m]) as any);
        let area=0;
        for(let i=0;i<index.count;i+=3){
          const tri=[0,1,2].map(j=>index.getX(i+j));
          if(tri.some(j=>p.getY(j)<.15))continue;
          const points=tri.map(j=>[p.getX(j),p.getZ(j)]);
          expect(signedArea(points)).toBeLessThan(0);
          for(const host of hosts)
            expect(clipping.intersection([points] as any,[host] as any)).toEqual([]);
          area-=signedArea(points);
        }
        expect(Math.abs(area-Math.abs(signedArea(expected[0][0])))).toBeLessThan(.01);
        tested++;
      }
      decks['release']({...cell,object:deck});
      expect(released).toHaveBeenCalledOnce();
    }
    expect(tested).toBe(16);
  }finally{roads.dispose();decks.dispose();}
},60000);
