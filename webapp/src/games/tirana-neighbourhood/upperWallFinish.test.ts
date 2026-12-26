import {expect,test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {appendBuildingShell} from './buildingShell';
import {windowRows} from './buildingAppearance';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {facadeFinish} from './upperFacade';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {wallWindowProjection} from './wallWindows.mjs';
import {UPPER_WALL,parapetTrim,upperWallEligible} from './upperWallFinish';

const block={
  id:'facade-test',neighbourhood:true,p:[[0,0],[16,0],[16,17],[0,17]],h:12.8,
  holes:[[[4,4],[4,11],[12,11],[12,4]]],
  tags:{building:'apartments','building:levels':'4'}
};

test('upper-wall treatment requires a coherent mapped grid and an unclaimed exterior',()=>{
  expect(upperWallEligible(block)).toBe(true);
  expect(upperWallEligible({...block,roofShape:'flat'})).toBe(true);
  for(const override of [
    {neighbourhood:false},{eastern:true},{name:'retained'}, {part:true}, {sourceBuildingId:'root'}, {special:'church'},
    {minHeight:1}, {roofHeight:2}, {roofShape:'hipped'}, {id:'551323414'}, {id:'651919189'},
    {tags:{building:'apartments'}}, {h:3.2},
    ...['amenity','construction','military','historic','shop','building:colour','building:material',
      'building:min_level','roof:material','roof:colour','roof:shape','roof:height','roof:levels']
      .map(k=>({tags:{...block.tags,[k]:'1'}}))
  ])expect(upperWallEligible({...block,...override})).toBe(false);
});

test('an exterior-only flag leaves the roof, courtyard, openings, tint and geometry intact',()=>{
  const shell=(roofShape:string)=>{
    const p:number[]=[],c:number[]=[],f:number[]=[],w:number[]=[];
    appendBuildingShell({...block,roofShape},p,c,f,w);
    return {p,c,f,w};
  };
  const plain=shell('hipped'),finished=shell('flat');
  expect({...finished,f:finished.f.map(v=>v%UPPER_WALL)}).toEqual(plain);
  expect(finished.f.slice(-24)).toEqual(Array(24).fill(4));
  expect(finished.f.slice(-48,-24)).toEqual(Array(24).fill(4+UPPER_WALL));
  expect(finished.f.slice(0,-48).every(n=>n===0)).toBe(true);
});

test('bevels fit the previous 32 by 18 cm envelope, including on diagonal roof edges',()=>{
  const edge={x:851,z:913,length:14,nx:.6,nz:-.8},roof=26.45;
  const geometry=parapetTrim(edge,roof);
  try{
    const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
    expect(geometry.index).toBeNull();
    expect(geometry.getAttribute('uv').count).toBe(p.count);
    expect(p.count).toBeLessThanOrEqual(60);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)-edge.x,z=p.getZ(i)-edge.z;
      expect(Math.abs(x*edge.nx+z*edge.nz)).toBeLessThan(.0901);
      expect(Math.abs(x*edge.nz-z*edge.nx)).toBeLessThan(edge.length/2+.0001);
      expect(Math.abs(p.getY(i)-roof-.16)).toBeLessThan(.1601);
      expect(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))).toBeCloseTo(1,4);
    }
  }finally{geometry.dispose();}
});

test('close wall relief reuses the standard shader without adding textures or varyings',()=>{
  const material=new T.MeshStandardMaterial(),release=installFacadePhotomaterials(material,undefined,false);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.fragmentShader).toContain('vCityWindow.y>1. && closeDetail>0. && coverage<1.');
  expect(shader.fragmentShader).toContain('vec3 upper = upperWallRelief(');
  expect(shader.vertexShader).toContain('mod(cityFacadeClass,16.)');
  // Count actual texture slots separately from the existing readiness
  // flags and atlas height. None of the trim lighting needs a new slot.
  const samplers=['cityFacadeAtlas','cityFacadeResponse','cityOrdinaryPlasterColor','cityOrdinaryPlasterResponse'];
  const declarations=(source:string,pattern:RegExp)=>Array.from(source.matchAll(pattern),m=>m[1]);
  // The stock physical shader and conditional sky chunk declare other
  // samplers even when their feature defines are off. Check the bindings
  // actually installed by this material.
  const declared=declarations(shader.fragmentShader,/uniform sampler2D (\w+);/g);
  expect(declared.filter(name=>Object.hasOwn(shader.uniforms,name))).toEqual(samplers);
  expect(Object.keys(shader.uniforms).sort()).toEqual([...samplers,
    'cityFacadeAtlasReady','cityFacadeResponseReady','cityOrdinaryPlasterReady','cityOrdinaryPlasterAtlasHeight',
    'cityOrdinaryPlinthReady','cityOrdinaryFiredReady','cityOrdinaryPanelReady'].sort());
  for(const source of [shader.vertexShader,shader.fragmentShader]){
    expect(declarations(source,/varying \w+ (vCity\w+);/g)).toEqual([
      'vCityFacade','vCityWindow','vCityWindowSize','vCityWallWeather','vCityPlasterMode'
    ]);
  }
  release.dispose();material.dispose();
});

test('count actual outer faces and upper bays in the shared map, excluding blank walls',()=>{
  let shells=0,faces=0,bays=0,tall=0;
  const districts=new Set(),styles=new Set();
  for(const b of NEIGHBOURHOOD.buildings){
    if(!upperWallEligible(b))continue;
    const rows=windowRows(b),character=cityFacadeCharacter(b),finish=facadeFinish(b,character,rows[0]);
    if(!finish||rows.length<2)continue;
    let columns=0;
    for(let i=0;i<b.p.length;i++){
      const a=b.p[i],z=b.p[(i+1)%b.p.length];
      const span=wallWindowProjection(b,rows,Math.hypot(z[0]-a[0],z[1]-a[1]),character,true,true);
      if(span){faces++;columns+=span.columns;}
    }
    if(!columns)continue;
    if(rows.length>=5)tall++;
    shells++;bays+=columns*(rows.length-1);styles.add(finish%4);
    const centre=b.p.reduce(([x,z]:number[],[u,v]:number[])=>[x+u/b.p.length,z+v/b.p.length],[0,0]);
    districts.add(Math.floor(centre[0]/960)+':'+Math.floor(centre[1]/960));
  }
  console.log('Multi-storey coverage',{shells,faces,bays,tall,districts:districts.size});
  expect(shells).toBeGreaterThan(1750);
  expect(tall).toBeGreaterThan(350);
  expect(faces).toBeGreaterThan(12500);
  expect(bays).toBeGreaterThan(92500);
  expect(districts.size).toBeGreaterThan(36);
  expect(styles.size).toBe(4);
});
