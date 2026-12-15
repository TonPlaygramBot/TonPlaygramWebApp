import * as T from 'three';
import type {FacadeEdge} from '../tirana-city-source/sourceCore.mjs';

// Two narrow stacks over the ground-floor openings on the bend. Model the
// turned balusters as short hexagonal profiles in the existing housing batch.
export function selimBalustrades(edge:FacadeEdge,base:number) {
 const vertices:number[]=[],colors:number[]=[];
 const cream=new T.Color(0xf1ecde),stone=new T.Color(0xd8d0bb);
 const add=(x:number,y:number,z:number,color:T.Color)=>{
  vertices.push(edge.a[0]+edge.ux*x+edge.nx*z,base+y,edge.a[1]+edge.uz*x+edge.nz*z);
  colors.push(color.r,color.g,color.b);
 };
 const slab=(u:number,y:number,z:number,w:number,h:number,d:number,col:T.Color)=>{
  const box=new T.BoxGeometry(w,h,d);
  const pos=box.getAttribute('position'),index=box.index!;
  for(let i=0;i<index.count;i++){
   const j=index.getX(i);
   // Local X follows the right-handed rotation used by the rest of the kit.
   const x=pos.getX(j);
   vertices.push(edge.a[0]+edge.ux*u+edge.nz*x+edge.nx*(z+pos.getZ(j)),base+y+pos.getY(j),
    edge.a[1]+edge.uz*u-edge.nx*x+edge.nz*(z+pos.getZ(j)));
   colors.push(col.r,col.g,col.b);
  }
  box.dispose();
 };
 const profile=[[.08,.078],[.22,.063],[.34,.084],[.61,.037],[.72,.067]];
 const sign=Math.sign(edge.ux*edge.nz-edge.uz*edge.nx);
 for(const y of [3.2,6.4])for(const f of [1/6,5/6]){
  const u=edge.length*f,w=f<.5?3.54:4.18;
  slab(u,y,.35,w,.17,.71,stone);
  slab(u,y+.76,.606,w,.094,.18,cream);
  const count=Math.round(w/.29);
  for(let j=0;j<count;j++){
   const x=u-w*.5+(j+.5)*w/count;
   const post=(side:number,i:number)=>{
    const [level,radius]=profile[i],a=side*sign*Math.PI/3;
    add(x+Math.cos(a)*radius,y+level,.606+Math.sin(a)*radius,cream);
   };
   for(let k=0;k<6;k++)for(let i=0;i<profile.length-1;i++){
    post(k,i);post(k,i+1);post(k+1,i);
    post(k+1,i);post(k,i+1);post(k+1,i+1);
   }
  }
  for(const side of [-1,1]){
   const x=u+side*(w/2-.076);
   slab(x,y+.40,.61,.15,.65,.15,cream);
   slab(x,y+.76,.30,.15,.094,.60,cream);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();
 return geo;
}
