import {expect,test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {windowRows} from './buildingAppearance';
import {appendBuildingShell,shellGeometry} from './buildingShell';
import {LOW_WALL,lowRiseFinish,lowRiseFront} from './lowRiseFacade';
import {paneCode} from './upperFacade';
import {MappedBuildingCells} from './MappedBuildingCells';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {wallWindowProjection} from './wallWindows.mjs';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {ARTERIAL_FRONTAGE_HOSTS} from '../tirana-street-life/arterialFrontageData.mjs';

const sample=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='318664715');

test('low wall finish respects recorded exteriors, retail owners and separate shells',()=>{
 const rows=windowRows(sample);
 expect(lowRiseFinish(sample,rows)).toBeGreaterThan(LOW_WALL);
 for(const change of [
   {name:'Named facade'},{sourceBuildingId:'root'},{part:true},{special:true},{minHeight:1},
   {id:'443994764'}, {id:[...ARTERIAL_FRONTAGE_HOSTS][0]}, {id:'651919189'},
   ...['building:material','building:colour','building:part','historic','military','amenity','construction','shop','office','craft','tourism']
     .map(key=>({tags:{...sample.tags,[key]:'yes'}}))
 ])expect(lowRiseFinish({...sample,...change},rows)).toBe(0);
 expect(lowRiseFinish(sample,[])).toBe(0);
 expect(lowRiseFinish(sample,[...rows,...rows])).toBe(0);
});

test('same bay codes in early district geometry and close glass, with unchanged shell and packed stride',()=>{
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([sample],wall,glass,true,false,true);
 const group=cells.build([sample],true);
 try {
  const windows=group.children.find(o=>o instanceof T.Mesh&&o.material===glass) as T.Mesh;
  const codes=windows.geometry.getAttribute('cityBay').array;
  const pos:number[]=[],colors:number[]=[],facades:number[]=[],packed:number[]=[],bare:number[]=[];
  appendBuildingShell(sample,pos,colors,facades,packed);
  appendBuildingShell(sample,bare,[]);
  expect(pos).toEqual(bare);
  const far=shellGeometry(pos,colors,facades,packed);
  const a=far.getAttribute('cityWindow');
  expect(a.array.byteLength).toBe(a.count*8);
  const expected:number[]=[],finish=lowRiseFinish(sample,windowRows(sample));
  const front=lowRiseFront(sample,finish);
  expect(front?.columns).toBe(2);
  for(const e of facadeEdges(sample.p)){
    const columns=front&&e.a===front.start?front.columns:Math.floor(e.length/4);
    for(let c=0;c<columns;c++)expected.push(...Array(6).fill(paneCode(finish&255,c,0)));
  }
  expect(Array.from(codes)).toEqual(expected);
  expect(Array.from(new Set(packed.filter((_,i)=>i%4===2)))).toEqual([0,512+finish]);
  far.dispose();
 } finally {
  group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
  cells.dispose();wall.dispose();glass.dispose();
 }
});

test('measured coverage counts only mapped outlines with a projected pane',()=>{
 let shells=0,faces=0,bays=0;
 const cells=new Set(),styles=new Set();
 for(const b of NEIGHBOURHOOD.buildings){
  if(housingProfile(b))continue;
  const rows=windowRows(b),finish=lowRiseFinish(b,rows);
  if(!finish)continue;
  let count=0;
  const front=lowRiseFront(b,finish);
  for(let i=0;i<b.p.length;i++){
    const p=b.p[i],q=b.p[(i+1)%b.p.length];
    const span=wallWindowProjection(b,rows,Math.hypot(p[0]-q[0],p[1]-q[1]),null,true);
    const columns=front&&front.start===p?front.columns:span?.columns;
    if(columns){faces++;count+=columns;}
  }
  if(!count)continue;
  shells++;bays+=count;styles.add(finish%4);
  const centre=b.p.reduce(([x,z]:number[],[u,v]:number[])=>[x+u/b.p.length,z+v/b.p.length],[0,0]);
  cells.add(Math.floor(centre[0]/960)+':'+Math.floor(centre[1]/960));
 }
 console.log('Single-tier coverage', {shells,faces,bays,cells:cells.size});
 expect(shells).toBeGreaterThan(25000);
 expect(faces).toBeGreaterThan(100000);
 expect(cells.size).toBeGreaterThan(65);
 expect(styles.size).toBe(4);
});

test('the treatment shares the wall material and remains available without external textures',()=>{
 const material=new T.MeshStandardMaterial();
 const lifecycle=installFacadePhotomaterials(material,undefined,false);
 const shader={...T.ShaderLib.standard,uniforms:{}};
 material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
 expect(shader.fragmentShader).toContain('packedFinish>=256.');
 expect(shader.fragmentShader).toContain('closeDetail*(1.-coverage)');
 expect(shader.vertexShader).toContain('step(2.5,cityWindow.y * 128.)');
 // Count the four textures separately from their readiness and atlas flags.
 const samplers=Array.from(shader.fragmentShader.matchAll(/uniform sampler2D (city\w+);/g),m=>m[1]);
 expect(samplers.filter(k=>Object.hasOwn(shader.uniforms,k))).toHaveLength(4);
 lifecycle.dispose();material.dispose();
});
