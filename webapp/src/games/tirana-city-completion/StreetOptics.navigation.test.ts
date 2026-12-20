// @vitest-environment node
import * as T from 'three';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {CityCompletionLayer} from './CityCompletionLayer';
import {CITY_COMPLETION,type Fixture} from './data.mjs';
import {SIGN_MOUNT} from './StreetOptics';

const print=vi.fn();
beforeEach(()=>{
 print.mockClear();
 const ctx=new Proxy({fillText:print},{get:(target,key)=>key==='fillText'?target.fillText:()=>{}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
});
afterEach(()=>vi.unstubAllGlobals());

function point(kind:string,i:number):Fixture {
 return {kind,id:kind+'-'+i,x:2+i*.03,z:0,point:[2+i*.03,0],y:.065,yaw:1.6,placement:'test'};
}
function data(fixtures:Fixture[]){
 return {...CITY_COMPLETION,trees:[],shrubs:[],arrows:[],parking:[],fixtures};
}

it('keeps each sign face mated to its actual Blender supports even at oblique headings',()=>{
 for(const [kind,mount] of [['direction',SIGN_MOUNT.direction],['speed',SIGN_MOUNT.small]] as const){
  const id=kind==='direction'?'way/283688265':'node/6808463892';
  const f=CITY_COMPLETION.fixtures.find(p=>p.id===id)!;
  const layer=new CityCompletionLayer({},data([f]));
  try{
   layer.update(1,f);
   const signs=layer['signs'];
   expect(signs.count).toBe(1);
   const frame=new T.Matrix4();
   signs.getMatrixAt(0,frame);
   const local=new T.Vector3().setFromMatrixPosition(frame).sub(new T.Vector3(f.x,f.y,f.z)).applyAxisAngle(new T.Vector3(0,1,0),-f.yaw);
   expect(local.x).toBeCloseTo(0,3);
   expect(local.y).toBeCloseTo(mount.height,4);
   const geometry=layer['batches'].get(kind==='speed'?'sign_pole':'direction_pole')!.meshes[0].geometry;
   geometry.computeBoundingBox();
   // No coplanar bracket fragments bleeding through the printed face.
   const gap=local.z-geometry.boundingBox!.max.z;
   expect(gap).toBeGreaterThan(.0005);
   expect(gap).toBeLessThan(.0015);
   if(kind==='direction'){
    const vertices=geometry.getAttribute('position');
    for(let i=0;i<vertices.count;i++)if(Math.abs(vertices.getX(i))>1.6)expect(vertices.getZ(i)).toBeGreaterThan(.06);
   }
   expect(local.z).toBeGreaterThan(.048);
   if(kind==='direction'){
    expect(print.mock.calls.map(([s])=>s).join(' ')).toBe(f.text!.replaceAll(';',' '));
   }else{
    const scale=new T.Vector3().setFromMatrixScale(frame);
    expect(scale.x).toBeCloseTo(scale.y,4);
   }
  }finally{layer.dispose();}
 }
});

it('changes the glass colour between geometry ticks and frees the optics on retirement',()=>{
 const controls={fixtures:[point('traffic_signals',1)],phaseAt:(id:string,t:number)=>
  id!==controls.fixtures[0].id?null:t<.1?'red' as const:t<.2?'amber' as const:'green' as const};
 const layer=new CityCompletionLayer({},data([point('traffic_signals',600)]),controls);
 const glass=layer['lenses'],col=new T.Color(),origin={x:0,z:0};
 const releases=vi.fn();
 glass.addEventListener('dispose',releases);
 glass.material.addEventListener('dispose',releases);
 glass.geometry.addEventListener('dispose',releases);
 glass.material.map!.addEventListener('dispose',releases);
 try{
  const lit=[0xff3628,0xffb62a,0x3ce486];
  for(let i=0;i<3;i++){
   layer.update(i/10,origin,true);
   expect(glass.count).toBe(6);
   for(let j=0;j<6;j++){
    glass.getColorAt(j,col);
    expect(col.getHex()).toBe(j===i?lit[i]:0x17231e);
   }
  }
  expect(glass.instanceMatrix.version).toBe(1);
  glass.geometry.computeBoundingBox();
  expect(glass.geometry.boundingBox!.max.z).toBeGreaterThan(.01);
  expect(glass.material.map!.generateMipmaps).toBe(true);
  layer.update(1,{x:1000,z:1000},true);
  expect(glass.count).toBe(0);
 }finally{layer.dispose();layer.dispose();}
 expect(releases).toHaveBeenCalledTimes(4);
});

it('uses one budget for a board and its posts and never drops the lens from a rendered housing',()=>{
 const fixtures=['street_lamp','stop','direction','traffic_signals'].flatMap((kind,k)=>
  Array.from({length:110},(_,i)=>point(kind,i+k*150)));
 const layer=new CityCompletionLayer({},data(fixtures));
 try{
  for(const battery of [false,true]){
   layer.update(battery?1:0,{x:0,z:0},battery);
   const count=(kind:string)=>layer['batches'].get(kind)!.meshes[0].count;
   expect(count('traffic_signals')).toBe(battery?40:96);
   expect(layer['lenses'].count).toBe(3*count('traffic_signals'));
   expect(layer['signs'].count).toBe(battery?64:128);
   expect(layer['signs'].count).toBe(count('direction_pole')+count('sign_pole'));
  }
 }finally{layer.dispose();}
});
