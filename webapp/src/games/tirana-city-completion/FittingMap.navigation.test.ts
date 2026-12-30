// @vitest-environment jsdom
import * as T from 'three';
import {afterEach,expect,test,vi} from 'vitest';
import {FittingMap} from './FittingMap';
import {GroundBays} from './GroundBays';
import {Roofline} from './Roofline';

afterEach(()=>vi.restoreAllMocks());

test('two storefront layers share one delayed request, power saving restores the original material and the final owner releases the texture',()=>{
  const loader=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const a=new FittingMap('leaves'),b=new FittingMap('leaves');
  a.update(true,true);
  b.update(false,false);
  expect(loader).not.toHaveBeenCalled();
  a.update(true,false);b.update(true,false);
  expect(loader).toHaveBeenCalledTimes(1);
  expect(a.strength.value).toBe(0);
  loader.mock.calls[0][1]!(new Image());
  a.update(true,false);b.update(true,false);
  expect(a.map.value).toBe(b.map.value);
  expect(a.map.value!.colorSpace).toBe(T.SRGBColorSpace);
  const disposed=vi.spyOn(a.map.value!,'dispose');
  a.update(true,true);
  expect(a.strength.value).toBe(0);
  expect(a.map.value).toBeNull();
  a.dispose();a.dispose();
  expect(disposed).not.toHaveBeenCalled();
  b.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
});

test('an unavailable surface or late response cannot hide the procedural finish or resurrect a retired map',()=>{
  const loader=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const pipe=new FittingMap('zinc');
  pipe.update(true,false);
  loader.mock.calls[0][3]!(new Error('missing'));
  for(let i=0;i<50;i++)pipe.update(true,false);
  expect(pipe.map.value).toBeNull();
  expect(loader).toHaveBeenCalledTimes(1);
  pipe.dispose();
  loader.mock.calls[0][1]!(new Image());
  pipe.update(true,false);
  expect(pipe.strength.value).toBe(0);
  expect(loader).toHaveBeenCalledTimes(1);
});

test('only nearby Career houses use the CC0 leaves and pipes, with the same geometry in both profiles',()=>{
  const loader=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
  const near={x:2,z:2},far={x:380,z:140};
  const mount={x:0,y:4,z:0,yaw:0,width:1.25,height:1.25,tint:0xffffff};
  const roof={...mount,profile:1 as const,ordinarySurface:true,pipe:mount,sills:[],shades:[]};
  const shapes:number[][]=[];
  for(const active of [false,true]){
    const group=new T.Group(),bays=new GroundBays(group,active),pipes=new Roofline(group,active);
    const draw=(v:typeof near,eco=false)=>{
      bays.update([{...mount,style:0}],v,eco);
      pipes.update([roof],v,eco);
    };
    draw(far);draw(near,true);
    expect(loader).not.toHaveBeenCalled();
    draw(near);
    expect(loader).toHaveBeenCalledTimes(active?2:0);
    shapes.push(group.children.filter(m=>m.visible).map(m=>(m as T.InstancedMesh).geometry.attributes.position.count));
    bays.dispose();pipes.dispose();
    expect(group.children).toHaveLength(0);
  }
  expect(shapes[0]).toEqual(shapes[1]);
});
