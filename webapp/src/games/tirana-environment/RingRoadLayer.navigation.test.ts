import {expect,it,vi} from 'vitest';
import {InstancedMesh,MeshStandardMaterial} from 'three';
import {EnvironmentMaterials} from './EnvironmentMaterials';
import {RingRoadLayer} from './RingRoadLayer';
import {DIRECTIONS,DIVIDERS} from './ringRoadData.mjs';

it('streams local panels and metalwork, observes race exclusions and releases only its own resources',()=>{
  const source=new EnvironmentMaterials(false);
  const layer=new RingRoadLayer(),race=new RingRoadLayer(()=>true);
  const [,x,z]=DIRECTIONS[0],point={x,z};
  const [,,a,b]=DIVIDERS[0];
  vi.stubGlobal('document',undefined);
  try{
    layer.update({x:0,z:0},false,0,source);
    expect(layer.group.children).toHaveLength(0);
    layer.update({x:a,z:b},false,0,source);
    const panels=layer.group.getObjectByName('Unaza · concrete median') as InstancedMesh;
    expect(panels.count).toBeGreaterThan(0);
    const expected=(range:number)=>DIVIDERS.filter(([,,u,v,p,q])=>Math.hypot(a-(u+p)/2,b-(v+q)/2)<=range).length;
    expect(panels.count).toBe(expected(256));
    const version=panels.instanceMatrix.version;
    layer.update({x:a+1,z:b},false,.5,source);
    expect(panels.instanceMatrix.version).toBe(version);
    layer.update({x:a,z:b},true,1,source);
    expect(panels.count).toBe(expected(140));
    layer.update(point,true,1,source);
    const posts=layer.group.getObjectByName('Unaza · aluminium signs') as InstancedMesh;
    expect(posts.count).toBeGreaterThan(0);
    race.update(point,false,0,source);
    race.update({x:a,z:b},false,0,source);
    expect(race.group.children).toHaveLength(0);
    layer.update({x:0,z:0},false,0,source);
    expect(posts.visible||panels.visible).toBe(false);
    const released=vi.spyOn(posts.geometry,'dispose');
    const shared=vi.spyOn(panels.material as MeshStandardMaterial,'dispose');
    layer.dispose();layer.dispose();layer.update(point,false,0,source);
    expect(layer.group.children).toHaveLength(0);
    expect(released).toHaveBeenCalledOnce();
    expect(shared).not.toHaveBeenCalled();
  }finally{
    vi.unstubAllGlobals();layer.dispose();race.dispose();source.dispose();
  }
});
