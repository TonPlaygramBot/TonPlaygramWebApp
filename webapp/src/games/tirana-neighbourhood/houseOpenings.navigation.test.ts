// @vitest-environment node
import {expect,it} from 'vitest';
import {Vector3,Mesh,MeshBasicMaterial,Raycaster} from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {houseFace,houseGrid,housingProfile} from '../tirana-east/housingCore.mjs';
import {housingGeometry} from '../tirana-east/HousingDetails';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {appendBuildingShell,type ShellBatch} from './buildingShell';
import {NEIGHBOURHOOD} from './data.mjs';

const home=(id:string)=>NEIGHBOURHOOD.buildings.find(b=>b.id===id);
const packed=(b:any)=>{
 const batch:ShellBatch={indices:[],uv:[],normals:[]};
 const windows:number[]=[];
 appendBuildingShell(b,[],[],[],windows,undefined,batch);
 return windows;
};

it('retains the mapped rows on the 5 m Tahir Sinani house, including above the doorway',()=>{
 const b=home('838247435'),near=WORLD.buildings.find(b=>b.id==='838247435')!;
 const grid=houseGrid(b,housingProfile(b))!;
 expect(grid.levels).toBe(2);expect(grid.floor).toBe(2.5);
 expect(houseGrid(near,housingProfile(near))).toEqual(grid);
 const encoded=packed(b),base=buildingGround(near);
 const mesh=new Mesh(housingGeometry(near),new MeshBasicMaterial());
 const vertices=mesh.geometry.getAttribute('position');
 expect(vertices.count/3).toBeLessThan(19*276);
 let openings=0;
 try{
  for(const [index,edge] of facadeEdges(b.p).entries()){
   const face=houseFace(grid,edge.length,index===grid.front)!;
   const start=(b.p.length+4*index)*4;
   expect(encoded[start+2]).toBe(2*512+face.entry+1);
   expect(encoded[start+3]).toBe(face.size);
   const y0=encoded[start+1]*128/65535-2;
   const y1=encoded[start+9]*128/65535-2;
   const nx=new Vector3(edge.nx,0,edge.nz);
   for(let j=0;j<2;j++)for(let i=0;i<face.columns;i++){
    const u=(i+.5)*edge.length/face.columns;
    const y=(j+.5-y0)/(y1-y0)*b.h;
    const point=new Vector3(edge.a[0]+u*edge.ux,y+base,edge.a[1]+u*edge.uz);
    const hit=new Raycaster(point.clone().add(nx),nx.clone().negate()).intersectObject(mesh)[0];
    expect(hit).toBeDefined();
    // Check the actual door panel and the mullions of both window tiers.
    if(j===0&&i===face.entry)expect(1-hit.distance).toBeCloseTo(.15,3);
    else{expect(1-hit.distance).toBeCloseTo(.22,3);openings++;}
    // Each jamb has two edges seated in the plaster. The inaccessible
    // back triangles should never have to be rendered.
    const door=j===0&&i===face.entry;
    let feet=0;
    for(let k=0;k<vertices.count;k++){
     const delta=new Vector3().fromBufferAttribute(vertices,k).sub(point);
     if(Math.abs(delta.dot(nx)+.01)>.001)continue;
     const dx=Math.abs(delta.x*edge.ux+delta.z*edge.uz);
     if(Math.abs(dx-(door?.575:.045))<.001&&Math.abs(delta.y)<1.3)feet++;
    }
    expect(feet).toBeGreaterThanOrEqual(4);
   }
  }
  expect(openings).toBe(19);
 }finally{mesh.material.dispose();mesh.geometry.dispose();}
});

it('keeps the centered canopy clear on odd and even runs, including the smallest house',()=>{
 let odd=0,even=0,homes=0;
 for(const b of NEIGHBOURHOOD.buildings){
  const grid=houseGrid(b,housingProfile(b));
  if(!grid)continue;
  homes++;
  expect(2.555*grid.doorScale).toBeLessThan(grid.floor);
  const front=facadeEdges(b.p).find(e=>e.a===b.p[grid.front]);
  if(!front)continue;
  const face=houseFace(grid,front.length,true)!;
  const pitch=front.length/face.columns;
  if(face.columns%2){
   expect(face.entry).toBe((face.columns-1)/2);odd++;
  }else{
   expect(face.entry).toBe(-1);even++;
   expect(pitch/2-grid.halfFrame*face.scaleX).toBeGreaterThan(.96);
  }
 }
 expect(homes).toBeGreaterThan(530);
 expect(odd).toBeGreaterThan(340);expect(even).toBeGreaterThan(170);
 const tiny=home('1426800009');
 expect(houseGrid(tiny,housingProfile(tiny))?.floor).toBe(2);
 expect(packed(tiny).some(x=>x>0)).toBe(true);
});

it('keeps independently authored, civic and historic houses out of the house projection',()=>{
 for(const id of ['396720105','1215772215','174188545']){
  const b=WORLD.buildings.find(b=>b.id===id)!;
  expect(houseGrid(b,housingProfile(b))).toBeNull();
  expect(packed(b).every(x=>x===0)).toBe(true);
 }
});
