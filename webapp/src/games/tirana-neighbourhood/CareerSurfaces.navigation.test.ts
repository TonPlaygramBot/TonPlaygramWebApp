// @vitest-environment node
import {StreetCovers,fittedCover} from './StreetCovers';
import {expect,it} from 'vitest';
import * as T from 'three';
import {careerRepairEligible,applyStreetWeathering,UrbanRoadCells} from './UrbanRoadCells';
import {appendBuildingShell,type ShellBatch} from './buildingShell';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {installCentralRelief} from '../tiranastreets-november/centralReliefMaterial';
import {weatherPaint} from '../tirana-street-detail/StreetDetailLayer';
import {STREET_DETAILS} from '../tirana-street-detail/sharedRoadDetails.mjs';

function compile(material:T.MeshStandardMaterial,maxTextures=16){
 const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
 material.onBeforeCompile(shader,{capabilities:{isWebGL2:true,precision:'highp',maxTextures}} as T.WebGLRenderer);
 return shader;
}
const road={a:[21000,0],b:[21035,0],w:6.2,tags:{surface:'asphalt'}};
it('keeps original carriageway bytes and positions, reserves crossings and known finishes',()=>{
 expect(careerRepairEligible(road,0,2)).toBe(true);
 expect(careerRepairEligible(road,23,0)).toBe(true);
 for(const style of [1,4,12,16,19,20,21,22,24,25,26,27,28,29,30,31])
  expect(careerRepairEligible(road,style,2)).toBe(false);
 for(const opt of [{walk:true},{bridge:true},{tunnel:true},{cycle:true},{covered:true},{layer:1},{reviewedSurface:true},
  {tags:{}},{tags:{surface:'concrete'}},{tags:{surface:'asphalt',smoothness:'bad'}},{access:'private'}])
  expect(careerRepairEligible({...road,...opt},0,2)).toBe(false);
 const zone=STREET_DETAILS.crossingZones![0];
 expect(careerRepairEligible({...road,a:[zone.x-2,zone.z],b:[zone.x+2,zone.z]},0,2)).toBe(false);
 const layer=new UrbanRoadCells(false,true,undefined,true);
 const style=layer['driveStyle'](road,0);
 const g=layer['surfaceMesh']([0,0,0,1,0,0,0,0,1],false,[style,0,style,127,style,254]).geometry;
 expect(Array.from(g.attributes.corridorMaterial.array)).toEqual([64,0,64,127,64,254]);
 expect(Array.from(g.attributes.careerRepair.array)).toEqual([1,1,1]);
 g.dispose();layer.dispose();
},60000);
it('binds fine repairs only to capable Career asphalt, preserving the wet film and existing sampler',()=>{
 for(const career of [false,true])for(const paving of [false,true]){
  const m=new T.MeshStandardMaterial({roughnessMap:new T.Texture()});
  applyStreetWeathering(m,.31,paving,true,false,undefined,{value:6},undefined,career);
  const shader=compile(m),code=shader.fragmentShader;
  expect(code.includes('vCareerRepair')).toBe(career&&!paving);
  expect(code.includes('1.58*bond.x')).toBe(career&&paving);
  expect(compile(m,8).fragmentShader).not.toContain('vCareerRepair');
  if(!paving){
   expect(code.match(/uniform sampler2D tiranaBinder;/g)).toHaveLength(1);
   expect(code.indexOf('trafficWear=tiranaAsphaltWear')).toBeLessThan(code.indexOf('rainFilm=clamp'));
  }
  m.roughnessMap!.dispose();m.dispose();
 }
});
it('keeps scuffs on longitudinal paint, with no instance lookup in the central merged draw',()=>{
 for(const kind of ['dash','center','edge','stop','mapped-zebra','zebra']){
  const m=new T.MeshStandardMaterial();
  weatherPaint(m,kind,true);
  const shader=compile(m);
  expect(shader.fragmentShader.includes('float scuff=')).toBe(['dash','center','edge'].includes(kind));
  expect(shader.vertexShader.includes('instanceMatrix*vec4(transformed')).toBe(kind!=='dash');
  m.dispose();
 }
});
it('uses the spare finish bit only on ordinary upper bays without changing dimensions or row counts',()=>{
 const b={id:'31704',neighbourhood:true,p:[[0,0],[18,0],[18,13],[0,13]],h:9.6,tags:{building:'apartments','building:levels':'3'}};
 function build(extra:object,careerDetail:boolean){
  const batch:ShellBatch={indices:[],uv:[],normals:[],careerDetail};
  const p:number[]=[],colors:number[]=[],classes:number[]=[],windows:number[]=[];
  appendBuildingShell({...b,...extra},p,colors,classes,windows,undefined,batch,0,true);
  return {p,colors,classes,windows,indices:batch.indices};
 }
 const before=build({},false),career=build({},true);
 expect(career.windows).not.toEqual(before.windows);
 expect({...career,windows:career.windows.map((v,i)=>i%4===2?v&~256:v)}).toEqual(before);
 for(const extra of [{name:'Named'},{siteUnderConstruction:true},{reviewedElevation:0},{reviewedWall:0},{originalHeight:10},
   ...['shop','entrance','building:colour','facade:material','access','construction','operator'].map(k=>({tags:{...b.tags,[k]:'yes'}}))])
  expect(build(extra,true)).toEqual(build(extra,false));
});
it('shares the shutter profile in the two existing batches with default-off cache keys',()=>{
 for(const career of [true,false]){
  const walls=new T.MeshStandardMaterial(),central=new T.MeshStandardMaterial();
  const maps=installFacadePhotomaterials(walls,undefined,false,undefined,true,false,career);
  installCentralRelief(central,{value:1,careerDetail:career});
  for(const m of [central,walls]){
   expect(compile(m).fragmentShader.includes('void careerShutters')).toBe(career);
   expect(m.customProgramCacheKey().includes('career-shutters')).toBe(career);
   m.dispose();
  }
  maps.dispose();
 }
});

it('keeps cover rims on supported asphalt after junction cuts, streams one batch and releases it',()=>{
 const p=[0,0,3,100,0,3,100,0,-3,0,0,-3];
 const strip={positions:p,indices:[0,1,2,0,2,3]};
 const road={a:[0,0],b:[100,0],w:6};
 expect(fittedCover(road,strip,0)?.x).toBeCloseTo(42);
 expect(fittedCover({...road,bridge:true},strip,0)).toBeUndefined();
 expect(fittedCover(road,strip,6)).toBeUndefined();
 p[3]=p[6]=42.25;
 expect(fittedCover(road,strip,0)).toBeUndefined();
 const group=new T.Group(),owner=new T.Group(),covers=new StreetCovers(group);
 const sites=Array.from({length:30},(_,i)=>({x:i*2-30,z:0,yaw:0}));
 covers.add(owner,sites);covers.add(owner,sites);
 covers.update({x:300,z:0},false);expect(group.children.length).toBe(0);
 covers.update({x:0,z:0},true);
 const batch=group.children[0] as T.InstancedMesh;
 expect(batch.count).toBe(10);
 covers.update({x:0,z:0},false);expect(batch.count).toBe(24);
 covers.remove(owner);covers.update({x:0,z:0},false);expect(batch.visible).toBe(false);
 let released=0;
 batch.geometry.addEventListener('dispose',()=>released++);
 covers.dispose();covers.dispose();
 expect(group.children.length).toBe(0);expect(released).toBe(1);
});

it('streams the actual Career road district near Skënderbej with covers attached to loaded strips',()=>{
 const layer=new UrbanRoadCells(false,true,undefined,true);
 const district=layer['districts'].find(d=>d.key==='0:0')!;
 layer['selectedDistricts'].add(district);
 for(const step of layer['buildDistrict'](district))void step;
 const covers=layer['covers']!;
 const placed=covers['owners'].get(district.root!)!;
 expect(placed?.length).toBeGreaterThan(0);
 covers.update(placed[0],false);
 expect(layer.group.getObjectByName('Career · cast iron street kit')?.visible).toBe(true);
 layer['releaseDistrict'](district);
 expect(covers['owners'].size).toBe(0);
 layer.dispose();
},120000);
