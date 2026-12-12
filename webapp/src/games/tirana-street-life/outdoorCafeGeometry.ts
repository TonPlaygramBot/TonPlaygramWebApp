import * as T from 'three';

type Point=[number,number,number];
type Profile=[number,number]; // radius, height
const tau=2*Math.PI;
const radial=(x:number,z:number,r:number,y:number,a:number):Point=>[x+Math.sin(a)*r,y,z+Math.cos(a)*r];

// The compact GLB has parallel seat backs and overlapping triangular covers.
// Repose the cloned meshes to match the close silhouette at the LOD boundary.
// Preserve both original fabric buffers, their footprint and triangle budget.
export function alignCafeFurniture(geo:T.BufferGeometry,material:string){
 const p=geo.getAttribute('position');
 if(material==='Cafe oak'){
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   if(Math.abs(x)<.68)continue; // table
   p.setXYZ(i,Math.sign(x)*(1.03-z),Math.min(.86,y),Math.abs(x)-1.03);
  }
 }else if((material==='Cafe awning fabric'||material==='Cafe awning stripe')&&
   p.count===60&&geo.index?.count===108){
  const stripe=material==='Cafe awning stripe'?1:0;
  for(let i=0;i<6;i++){
   const start=10*i;
   p.setXYZ(start,0,2.8,0);
   for(let k=0;k<=2;k++){
    const angle=(2*i+stripe+k*.5)*tau/12;
    const rim=radial(0,0,1.72,k===1?2.29:2.32,angle);
    p.setXYZ(start+1+k,...rim);
    p.setXYZ(start+4+k,...rim);
    p.setXYZ(start+7+k,rim[0],k===1?2.164:2.211,rim[2]);
   }
   for(let k=0;k<2;k++){
    const a=start+4+k;
    geo.index.array.set([start,a-3,a-2,a,a+3,a+1,a+1,a+3,a+4],i*18+k*9);
   }
  }
 }else return;
 geo.computeVertexNormals();
 geo.computeBoundingBox();
 geo.computeBoundingSphere();
}

// Original in-project close-up art, in metres. Bake colours and normals once
// so the saucers, stems, timber, cushions and cloth need no per-object draws.
class Surface {
 private positions:number[]=[];
 private colors:number[]=[];
 private rgb=new T.Color();
 triangle(color:number,a:Point,b:Point,c:Point){
  this.positions.push(...a,...b,...c);
  const {r,g,b:blue}=this.rgb.setHex(color);
  this.colors.push(r,g,blue,r,g,blue,r,g,blue);
 }
 quad(color:number,a:Point,b:Point,c:Point,d:Point){
  this.triangle(color,a,b,d);this.triangle(color,b,c,d);
 }
 // Profile order goes from the base up the outside and over the rim.
 turned(color:number,x:number,z:number,profile:Profile[],n=12){
  for(let i=0;i<n;i++){
   const a=tau*i/n,b=tau*(i+1)/n;
   for(let j=1;j<profile.length;j++){
    const [r,y]=profile[j-1],[s,v]=profile[j];
    const p=radial(x,z,r,y,a),q=radial(x,z,r,y,b);
    const t=radial(x,z,s,v,a),u=radial(x,z,s,v,b);
    if(r)this.triangle(color,p,q,t);
    if(s)this.triangle(color,q,u,t);
   }
  }
 }
 // Open ends terminate inside the next joint.
 rail(color:number,a:Point,b:Point,r:number,n=5){
  const start=new T.Vector3(...a),end=new T.Vector3(...b);
  const axis=end.clone().sub(start).normalize();
  const u=new T.Vector3(0,1,0);
  if(Math.abs(axis.y)>.95)u.set(1,0,0);
  u.cross(axis).normalize().multiplyScalar(r);
  const v=axis.clone().cross(u);
  const at=(p:T.Vector3,i:number)=>p.clone()
   .addScaledVector(u,Math.cos(tau*i/n)).addScaledVector(v,Math.sin(tau*i/n)).toArray() as Point;
  for(let i=0;i<n;i++)this.quad(color,at(start,i),at(start,i+1),at(end,i+1),at(end,i));
 }
 geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
 }
}

const iron=0x353335,oak=0x935c36,honey=0xbe8951,brass=0xbd955b,ivory=0xfff1d3;

function chair(body:Surface,trim:Surface,side:number){
 const x=.595*side,z=side>0?.04:-.034;
 // A pair of inward-facing bentwood chairs. Open backs avoid a solid slab
 // at eye level and leave the two place settings visible from the street.
 const local=(u:number,y:number,v:number):Point=>[
  x+side*(u*.985-v*.17),y,z+side*(v*.985+u*.17)
 ];
 body.turned(oak,x,z,[[0,.411],[.205,.411],[.212,.447],[.20,.456],[0,.456]],14);
 trim.turned(0xd4c6b3,x,z,[[.19,.456],[.194,.476],[.175,.49],[0,.49]],14);
 for(const u of [-1,1])for(const v of [-1,1]){
  body.rail(iron,local(u*.174,-.11,v*.153),local(u*.126,.42,v*.112),.016);
  if(u>0)body.rail(oak,local(.126,.42,v*.112),local(.155,.87,v*.168),.019);
 }
 body.turned(iron,x,z,[[.192,.191],[.192,.208]],12);
 const back=(i:number,y:number)=>local(.227-.072*(i/3)**2+.10*(y-.84),y,i*.057);
 for(let i=-3;i<3;i++){
  body.quad(i%2?0xa87343:honey,back(i,.763),back(i+1,.763),back(i+1,.862),back(i,.862));
  body.rail(oak,back(i,.862),back(i+1,.862),.016,4);
 }
 for(const i of [-2,0,2])body.rail(oak,back(i,.44),back(i,.78),.009,4);
}

function espresso(body:Surface,side:number){
 const x=side*.226,z=side*.049;
 const china=0xfff7ea;
 body.turned(0x734a2d,x,z,[[.096,.775],[0,.775]]);
 body.turned(china,x,z,[[.067,.777],[.092,.787],[.086,.791],[.071,.782],[0,.782]]);
 body.turned(china,x,z,[[.027,.782],[.044,.806],[.051,.866],[.045,.866],[.043,.855]]);
 body.turned(0xc68344,x,z,[[.046,.858],[.037,.858]]);
 body.turned(0x4b2819,x,z,[[.037,.858],[0,.858]]);
 const grip=(y:number,d:number):Point=>[x,y,z+d*side];
 body.rail(china,grip(.803,.037),grip(.808,.067),.007,4);
 body.rail(china,grip(.808,.067),grip(.847,.068),.007,4);
 body.rail(china,grip(.847,.068),grip(.849,.045),.007,4);
 // Folded napkin and teaspoon alongside the demitasse.
 const u=x-.044*side,v=z-.171*side;
 body.quad(0xf9ebcf,[u-.072,.776,v-.044],[u-.072,.776,v+.044],[u+.072,.776,v+.044],[u+.072,.776,v-.044]);
 body.rail(0xd6d6cb,[u-.062,.781,v],[u+.032,.781,v],.005,4);
 body.turned(0x9c9fa1,u+.045,v,[[.013,.78],[.017,.785],[0,.784]],7);
}

function planter(body:Surface){
 const x=.37,z=-.548;
 body.turned(0xad5639,x,z,[[.124,-.11],[.166,.317],[.175,.33]],12);
 body.turned(0xd78356,x,z,[[.172,.305],[.183,.316],[.183,.352],[.152,.352]],12);
 body.turned(0x402e23,x,z,[[.153,.339],[0,.339]]);
 const greens=[0x3c6231,0x719244,0x365336,0x8e9b51,0x527439];
 for(let i=0;i<30;i++){
  const a=i*2.39996,r=.20-.035*(i%5);
  const h=.48+.081*(i%5)+.07*Math.sin(a);
  const root=radial(x,z,.034,.332,a);
  const tip=radial(x,z,r+.078,h,a);
  const mid=radial(x,z,r*.78,.176+h*.61,a);
  const l=radial(mid[0],mid[2],.041,mid[1]-.016,a-.5*Math.PI);
  const b=radial(mid[0],mid[2],.041,mid[1]-.016,a+.5*Math.PI);
  body.triangle(greens[i%5],root,l,mid);
  body.triangle(greens[(i+1)%5],root,mid,b);
  body.triangle(greens[(i+1)%5],mid,l,tip);
  body.triangle(greens[(i+2)%5],mid,tip,b);
 }
 for(let i=0;i<6;i++){
  const [u,y,v]=radial(x,z,.124,.695+.071*Math.sin(i*9),i*2.4);
  body.rail(0x526d35,[x,.35,z],[u,y,v],.005,3);
  body.turned(i%2?0xec6f55:0xcd3c49,u,v,[[.009,y],[.043,y+.042],[0,y+.058]],5);
 }
}

function parasol(body:Surface,trim:Surface){
 body.turned(0x765537,0,0,[[.021,.772],[.021,2.73]],9);
 body.turned(brass,0,0,[[.043,1.966],[.043,2.023],[.022,2.034]]);
 body.turned(brass,0,0,[[.052,2.762],[.048,2.81],[0,2.846]]);
 // Twelve shaped gores, stitched hems and a shallow scallop on each valance.
 // The pole, ribs and collar are real geometry visible from underneath.
 const radius=.975;
 for(let i=0;i<12;i++){
  const a=i*tau/12;
  const cloth=i%2?body:trim, pale=i%2?ivory:0xfff9e9;
  body.rail(0x7f613d,[0,2.52,0],radial(0,0,radius,2.303,a),.011,4);
  body.rail(brass,[0,1.997,0],radial(0,0,.52,2.404,a),.009,4);
  for(let j=0;j<4;j++){
   const edge=(k:number,y:number,sag:number)=>radial(0,0,radius,y-sag*Math.sin(k*Math.PI/4),a+k*tau/48);
   const fabric=(k:number,r:number,y:number)=>radial(0,0,r,y-.028*Math.sin(k*Math.PI/4),a+k*tau/48);
   const lo=edge(j,2.32,.029),hi=edge(j+1,2.32,.029);
   const p=fabric(j,.58,2.557),q=fabric(j+1,.58,2.557);
   cloth.triangle(pale,[0,2.8,0],p,q);
   cloth.quad(pale,p,lo,hi,q);
   cloth.quad(i%2?0xd3b88c:0xd9c7b0,lo,edge(j,2.228,.047),edge(j+1,2.228,.047),hi);
   body.quad(0xe5d1a8,edge(j,2.228,.047),edge(j,2.211,.047),edge(j+1,2.211,.047),edge(j+1,2.228,.047));
  }
 }
}

export function cafeCloseGeometry(){
 const body=new Surface(),trim=new Surface();
 body.turned(iron,0,0,[[.179,-.108],[.179,.033],[.103,.051],[.043,.074],[.043,.699],[.14,.723]],14);
 body.turned(oak,0,0,[[0,.712],[.348,.712],[.357,.72],[.357,.761]],22);
 body.turned(brass,0,0,[[.357,.761],[.354,.773],[.333,.773]],22);
 // Oak slats end at matching vertices of the brass surround. The middle
 // board has a diamond inlay around the parasol pole.
 const edge=(i:number)=>radial(0,0,.333,.773,tau*i/22);
 const timber=[0xc69460,0xd2a674,0xe0b47c,0xcf9e6c,0xddaf79];
 body.triangle(timber[0],edge(0),edge(1),edge(-1));
 for(let i=1;i<10;i++){
  const tint=timber[i%timber.length];
  if(i===5){
   const mid:Point=[0,.773,0];
   body.triangle(tint,edge(i),edge(i+1),mid);
   body.triangle(timber[1],edge(i+1),edge(-i-1),mid);
   body.triangle(tint,edge(-i-1),edge(-i),mid);
   body.triangle(timber[1],edge(-i),edge(i),mid);
  }else body.quad(tint,edge(i),edge(i+1),edge(-i-1),edge(-i));
 }
 body.triangle(timber[0],edge(10),edge(11),edge(-10));
 for(const side of [-1,1]){chair(body,trim,side);espresso(body,side);}
 // A blue-green glass carafe with a pale paper label.
 body.turned(0x326868,-.07,-.214,[[.042,.774],[.042,.911],[.021,.946],[.021,1.01],[0,1.01]],9);
 body.turned(0xfcf1cc,-.07,-.214,[[.043,.81],[.043,.874]],9);
 body.turned(brass,-.07,-.214,[[.022,.995],[.022,1.013],[0,1.013]],9);
 planter(body);parasol(body,trim);
 return {body:body.geometry(),trim:trim.geometry()};
}
