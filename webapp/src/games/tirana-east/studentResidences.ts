import * as T from 'three';
import type {FacadeEdge} from '../tirana-city-source/sourceCore.mjs';

// OSM entrance=yes nodes on dormitory outlines, Albania 2026-12-12.
// Keep both coordinates. Moving a wall must invalidate the doorway.
const entrances:Record<string,[number,number]>={
 '344111059':[1028.93,811.8], // 12207477667
 '467502157':[994.95,826.88], // 12072531796
 '467502180':[1597.23,824.6], // 12084064393
 '548017164':[1141.78,721.23], // 12068939900
 '548717179':[1542.06,811.31], // 12084064394
 '548718011':[1498.82,871.45], // 12084064395
 '1217286573':[1440.68,736.78], // 12072531775
};

export function studentEntrance(id:string,edges:FacadeEdge[]){
 const location=entrances[id];
 if(!location)return;
 const [x,z]=location;
 const before=edges.find(e=>e.b[0]===x&&e.b[1]===z);
 const after=edges.find(e=>e.a[0]===x&&e.a[1]===z);
 // The Blender canopy projects 1.75 m along each of two near-collinear edges.
 if(!before||!after||Math.min(before.length,after.length)<1.75||
    before.nx*after.nx+before.nz*after.nz<.998)return;
 return {x,z,yaw:Math.atan2(before.nx+after.nx,before.nz+after.nz)};
}

// Flat colour panels join the existing vertex-colour cell batch. Dormitory
// numbers are wayfinding artwork using the mapped name, including dual names.
function panels(){
 const positions:number[]=[],colours:number[]=[];
 function rect(x:number,y:number,z:number,w:number,h:number,colour:T.Color){
  for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
   positions.push(x+w*dx/2,y+h*dy/2,z);
   colours.push(colour.r,colour.g,colour.b);
  }
 }
 function geometry(){
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  mesh.computeVertexNormals();
  return mesh;
 }
 return {rect,geometry};
}

export function residenceNumber(name:string){
 const numbers=name.match(/\d+/g);
 if(!numbers)return;
 const {rect,geometry}=panels(),ink=new T.Color(0xfdf8ec);
 const label=numbers.join('–');
 const segments=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f];
 const strokes=[[0,.16],[.08,.08],[.08,-.08],[0,-.16],[-.08,-.08],[-.08,.08],[0,0]];
 rect(0,2.76,1.565,.19+.26*label.length,.49,new T.Color(0x184451));
 for(let i=0;i<label.length;i++){
  const mask=label[i]==='–'?0x40:segments[Number(label[i])];
  const offset=.26*(i-(label.length-1)/2);
  strokes.forEach(([x,y],j)=>{
   if(mask&(1<<j))rect(offset+x,2.76+y,1.575,x ? .039 : .18,x ? .15 : .039,ink);
  });
 }
 return geometry();
}

export function studentPlinth(edge:FacadeEdge,height:number){
 const {rect,geometry}=panels();
 rect(0,height/2,.025,edge.length,height,new T.Color(0x919398));
 return geometry().rotateY(edge.yaw).translate(edge.x,0,edge.z);
}
