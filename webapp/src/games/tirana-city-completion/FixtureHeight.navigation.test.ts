// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {fixtureBase} from '../tirana-neighbourhood/raisedPaving';
import {CityCompletionLayer} from './CityCompletionLayer';

function paving(code=32){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([
  -5,.115,-5, 5,.23,-5, -5,.115,5
 ],3));
 g.setAttribute('corridorMaterial',new T.Uint8BufferAttribute([code,code,code],1));
 return g;
}

it('follows a lowered crossing only under the fixture contact',()=>{
 for(const style of [32,40,63,31,64,8]){
  const g=paving(style),source={raisedPavingAt:()=>g};
  expect(fixtureBase(source,0,-2,.065)).toBeCloseTo(style>=32&&style<64 ? .1725 : .065,5);
  expect(fixtureBase(source,2,4,.065)).toBe(.065); // outside the clipped walk
  expect(fixtureBase(source,0,-2,7)).toBe(7); // unrelated level
  expect(fixtureBase(undefined,0,-2,.065)).toBe(.065);
  g.dispose();
 }
});

it('keeps labels, lenses and the bottoms of baked fixtures on the same streamed surface',()=>{
 const g=paving();
 let visible=false;
 const source={raisedPavingAt:()=>visible ? g : undefined};
 const data={
  fixtures:['stop','traffic_signals','litter_bin','waste_container'].map((kind,i)=>Object.freeze({
   id:'test-'+kind,x:i-2,z:-2,point:[i-2,-2],y:.065,yaw:0,kind,placement:'test'
  })),
  trees:[],shrubs:[],parking:[],arrows:[],greenAreas:[],source:{}
 };
 const ctx=new Proxy({},{get:()=>()=>{}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
 const layer=new CityCompletionLayer({paving:source},data);
 const instanceY=(mesh:T.InstancedMesh)=>{
  expect(mesh.count).toBeGreaterThan(0);
  const m=new T.Matrix4();
  mesh.getMatrixAt(0,m);
  return m.elements[13];
 };
 const base=(name:string)=>Math.min(...layer['batches'].get(name)!.meshes.map(mesh=>{
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.min.y+instanceY(mesh);
 }));
 try{
  const count=layer.group.children.length;
  for(const [tick,loaded] of [false,true,false].entries()){
   visible=loaded;
   layer.update(tick,{x:0,z:0},true);
   expect(layer.group.children).toHaveLength(count);
   for(const [i,name] of ['sign_pole','traffic_signals','litter_bin','waste_container'].entries()){
    const floor=loaded ? .115+.115*(3+i)/10 : .065;
    expect(base(name)).toBeCloseTo(floor,5);
    if(i===0)expect(instanceY(layer['signs'])).toBeCloseTo(floor+2.43,5);
    if(i===1)expect(instanceY(layer['lenses'])).toBeCloseTo(floor+3.8,5);
   }
  }
 }finally{layer.dispose();g.dispose();vi.unstubAllGlobals();}
});

it('samples both direction posts across a ramp and keeps the printed face on their frame',()=>{
 const g=paving(),ctx=new Proxy({},{get:()=>()=>{}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
 const f=Object.freeze({id:'onslope',x:0,z:-2,point:[0,-2],y:.065,yaw:Math.PI/4,kind:'direction',placement:'test',text:'Tiranë'});
 const layer=new CityCompletionLayer({paving:{raisedPavingAt:()=>g}},
   {fixtures:[f],trees:[],shrubs:[],parking:[],arrows:[],greenAreas:[],source:{}});
 try{
  layer.update(1,f);
  const mesh=layer['batches'].get('direction_pole')!.meshes[0];
  const m=new T.Matrix4();
  mesh.getMatrixAt(0,m);
  const x=.46/Math.SQRT2;
  const expected=.115+.115*(5-x)/10;
  expect(m.elements[13]).toBeCloseTo(expected,5);
  const p=mesh.geometry.getAttribute('position');
  for(let i=0;i<p.count;i++)if(p.getY(i)===0)expect(Math.abs(Math.abs(p.getX(i))-.46)).toBeLessThan(.072);
  layer['signs'].getMatrixAt(0,m);
  expect(m.elements[13]).toBeCloseTo(expected+3.23,5);
 }finally{layer.dispose();g.dispose();vi.unstubAllGlobals();}
});
