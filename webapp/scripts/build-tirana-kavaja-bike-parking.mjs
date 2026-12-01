/** Original two-piece low-poly glTF kit for the Kavaja rack pass. */
import {Buffer} from 'node:buffer';
import {writeFile} from 'node:fs/promises';
const mesh=()=>({p:[],n:[],ix:[]});
function tube(m,points,r){
 const base=m.p.length/3,sides=8;
 for(let i=0;i<points.length;i++){
  const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
  const dy=b[0]-a[0],dz=b[1]-a[1],inv=1/Math.hypot(dy,dz);
  for(let j=0;j<sides;j++){
   const t=j/sides*Math.PI*2, nx=Math.cos(t),ny=-Math.sin(t)*dz*inv,nz=Math.sin(t)*dy*inv;
   m.p.push(nx*r,p[0]+ny*r,p[1]+nz*r);m.n.push(nx,ny,nz);
  }
 }
 for(let i=0;i<points.length-1;i++)for(let j=0;j<sides;j++){
  const a=base+i*sides+j,b=base+i*sides+(j+1)%sides;
  m.ix.push(a,a+sides,b,b,a+sides,b+sides);
 }
}
function box(m,x,y,z,w,h,d){
 const f=[
 [[1,0,0],[x+w/2,y-h/2,z-d/2],[0,h,0],[0,0,d]],
 [[-1,0,0],[x-w/2,y-h/2,z+d/2],[0,h,0],[0,0,-d]],
 [[0,1,0],[x-w/2,y+h/2,z+d/2],[w,0,0],[0,0,-d]],
 [[0,-1,0],[x-w/2,y-h/2,z-d/2],[w,0,0],[0,0,d]],
 [[0,0,1],[x-w/2,y-h/2,z+d/2],[w,0,0],[0,h,0]],
 [[0,0,-1],[x+w/2,y-h/2,z-d/2],[-w,0,0],[0,h,0]]
 ];
 for(const [n,o,u,v] of f){
  const b=m.p.length/3;
  for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){m.p.push(...o.map((x,k)=>x+i*u[k]+j*v[k]));m.n.push(...n);}
  m.ix.push(b,b+1,b+2,b,b+2,b+3);
 }
}
function arc(center,rad,segments=10){
 return Array.from({length:segments+1},(_,i)=>[center+Math.sin(Math.PI*i/segments)*rad,-Math.cos(Math.PI*i/segments)*rad]);
}
const stand=mesh(),wheel=mesh();
tube(stand,[[.02,-.33],...arc(.49,.33),[.02,.33]],.035);
for(const z of [-.33,.33])box(stand,0,.015,z,.152,.03,.17);
tube(wheel,[[.032,-.148],...arc(.09,.148,8),[.032,.148]],.022);
box(wheel,0,.022,0,.102,.044,.407);
const nodes=[],meshes=[],views=[],accessors=[],chunks=[];let n=0;
function accessor(list,type,index=false){
 const b=index?Buffer.alloc(list.length*2):Buffer.alloc(list.length*4);
 list.forEach((v,i)=>index?b.writeUInt16LE(v,2*i):b.writeFloatLE(v,4*i));
 const view=views.length;views.push({buffer:0,byteOffset:n,byteLength:b.length,target:index?34963:34962});
 chunks.push(b);n+=b.length;
 if(n%4){const pad=4-n%4;chunks.push(Buffer.alloc(pad));n+=pad;}
 const k=index?1:3,a={bufferView:view,componentType:index?5123:5126,count:list.length/k,type};
 if(type==='VEC3') {
  a.min=[0,1,2].map(i=>Math.min(...list.filter((_,j)=>j%3===i)));
  a.max=[0,1,2].map(i=>Math.max(...list.filter((_,j)=>j%3===i)));
 }
 return accessors.push(a)-1;
}
for(const [name,m] of Object.entries({stand,wheel_loop:wheel})){
 const ix=meshes.length;
 const attributes={POSITION:accessor(m.p,'VEC3'),NORMAL:accessor(m.n,'VEC3')};
 meshes.push({name,primitives:[{attributes,indices:accessor(m.ix,'SCALAR',true),material:0}]});nodes.push({name,mesh:ix});
}
const gltf={asset:{version:'2.0',generator:'TonPlayGram original Kavaja streetscape kit'},scene:0,scenes:[{nodes:[0,1]}],
 nodes,meshes,materials:[{name:'Brushed zinc',pbrMetallicRoughness:{baseColorFactor:[.33,.37,.38,1],metallicFactor:.61,roughnessFactor:.51}}],
 accessors,bufferViews:views,buffers:[{byteLength:n,uri:'data:application/octet-stream;base64,'+Buffer.concat(chunks).toString('base64')}]};
const target=new URL('../public/assets/tirana-streets/city-realism/kavaja-bike-parking.gltf',import.meta.url);
await writeFile(target,JSON.stringify(gltf)+'\n');
