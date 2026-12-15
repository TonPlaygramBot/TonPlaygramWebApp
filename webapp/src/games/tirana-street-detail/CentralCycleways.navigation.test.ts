import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {CentralCycleways} from './CentralCycleways';
import {beginCityFrame} from '../tiranastreets/renderSettings';

afterEach(()=>vi.restoreAllMocks());

function setup(){
 const noop=()=>{};
 const rotate=vi.fn();
 const ctx={createLinearGradient:()=>({addColorStop:noop}),fillRect:noop,rotate,
  save:noop,restore:noop,translate:noop,scale:noop,beginPath:noop,moveTo:noop,
  lineTo:noop,ellipse:noop,stroke:noop,closePath:noop};
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const path={way:'way/1569568051',nodes:['a','b'],kind:'path',oneway:0,width:2.4,a:[0,5],b:[40,5],surface:'asphalt'};
 const cycles=[path,{...path,way:'way/670005929',oneway:1,a:[0,-5],b:[40,-5]}];
 const world={roads:[{a:[0,0],b:[40,0],w:6,name:'Road'}],buildings:[]};
 const layer=new CentralCycleways(world,{cycles,decals:[],posts:[],accuracy:'fixture'});
 const drain=()=>{for(let i=0;i<60;i++){beginCityFrame();layer.advance(false);}};
 return {layer,rotate,drain};
}

it('loads two directions, a one-way stencil and instanced edging on demand then frees the shared resources once',()=>{
 const {layer,rotate,drain}=setup();
 layer.select({x:215,z:0},true);drain();
 expect(layer.group.children.length).toBe(0);
 layer.select({x:215,z:0},false);drain();
 expect(layer.group.children.length).toBe(2);
 expect(rotate.mock.calls.map(c=>c[0])).toEqual([0,Math.PI,0]);
 const [a,b]=layer.group.children;
 const edge=a.children[1] as T.InstancedMesh;
 expect(edge.isInstancedMesh).toBe(true);
 expect(edge.count).toBeGreaterThan(2);
 expect((b.children[1] as T.InstancedMesh).geometry).toBe(edge.geometry);
 const surface=a.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 expect(surface.material.map?.wrapT).toBe(T.RepeatWrapping);
 const resources=[surface.material.map!,surface.material,surface.geometry,edge,edge.geometry];
 const dispose=resources.map(r=>vi.spyOn(r,'dispose'));
 layer.select({x:700,z:0},false);drain();
 expect(a.visible).toBe(false);
 layer.dispose();layer.dispose();
 layer.select({x:20,z:0},false);drain();
 expect(layer.group.children.length).toBe(0);
 for(const spy of dispose)expect(spy).toHaveBeenCalledTimes(1);
});

it('cancels pending generation when leaving the area and supports re-entry',()=>{
 const {layer,drain}=setup();
 layer.select({x:5,z:0},false);layer.select({x:555,z:0},false);drain();
 expect(layer.group.children.length).toBe(0);
 layer.select({x:5,z:0},true);drain();
 expect(layer.group.children.length).toBe(2);
 layer.dispose();
});

it('a long diagonal stays unloaded outside the real corridor, then reuses the cached road mesh',()=>{
 const noop=()=>{};
 const ctx={createLinearGradient:()=>({addColorStop:noop}),fillRect:noop,rotate:noop,save:noop,
  restore:noop,translate:noop,scale:noop,beginPath:noop,moveTo:noop,lineTo:noop,ellipse:noop,stroke:noop,closePath:noop};
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const cycles=[{way:'way/fixture',district:true,nodes:['a','b'],kind:'path',oneway:0,width:2,
  a:[3020,3800],b:[3550,4330],surface:'asphalt'}];
 const layer=new CentralCycleways({roads:[],buildings:[]},{cycles,decals:[],posts:[],accuracy:'fixture'});
 const view=(x:number,z:number)=>{
  layer.select({x,z},true);
  for(let i=0;i<120;i++){beginCityFrame();layer.advance(true);}
 };
 view(3020,4330);
 expect(layer.group.children.length).toBe(0);
 view(3020,3800);
 expect(layer.group.children.length).toBe(1);
 const first=layer.group.children[0];
 view(3020,4330);
 expect(first.visible).toBe(false);
 view(3550,4330);
 expect(layer.group.children).toHaveLength(1);
 expect(layer.group.children[0]).toBe(first);
 expect(first.visible).toBe(true);
 layer.dispose();
});

it('streams right-side projections beside their source road without registering a second cycle centreline',()=>{
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
 const section={way:'way/173691260',nodes:['11072167885','4653148031'],district:true,kind:'path',oneway:1,side:1 as const,
  width:1.38,surface:'asphalt',a:[-705.15,331.1],b:[-646.87,318.77]};
 const world={roads:[{a:[-706,327.09],b:[-647.72,314.76],w:6.2,name:'Rruga Myslym Shyri'}],buildings:[]};
 const layer=new CentralCycleways(world,{cycles:[],sideTracks:[section],decals:[],posts:[],accuracy:'estimated'});
 layer.select({x:-685,z:327},false);
 for(let i=0;i<150;i++){beginCityFrame();layer.advance(false);}
 const group=layer.group.getObjectByName(section.way)!;
 expect(group.userData.twoWay).toBe(false);
 expect(group.userData.tiles).toBeGreaterThan(15);
 expect(group.getObjectByName('Asphalt and directional paint')).toBeTruthy();
 layer.select({x:-102,z:204},true);
 expect(group.visible).toBe(false);
 layer.dispose();
 expect(layer.group.children).toHaveLength(0);
});
