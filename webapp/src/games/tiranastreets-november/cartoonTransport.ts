import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Original transport silhouettes for the illustrated city. These meshes have
 * no model, flight-control, physics or inventory data attached. */
const cream=0xf0dcad, ink=0x39556e, coral=0xc97859, moss=0x799d90, ochre=0xd1a557;
/** Bake static pieces by paint, leaving animated rotor roots independent. */
function batchPaint(root:T.Group,excludeChildren=false){
 root.updateWorldMatrix(true,true);
 const inverse=new T.Matrix4().copy(root.matrixWorld).invert();
 const byMaterial=new Map<T.Material,T.Mesh[]>();
 const pick=(part:T.Object3D)=>{
  if(!(part instanceof T.Mesh)||Array.isArray(part.material))return;
  const list=byMaterial.get(part.material)??[];list.push(part);byMaterial.set(part.material,list);
 };
 if(excludeChildren)root.children.forEach(pick);else root.traverse(pick);
 for(const [material,parts] of byMaterial){
  if(parts.length<2)continue;
  const copies=parts.map(o=>(o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone())
   .applyMatrix4(new T.Matrix4().copy(inverse).multiply(o.matrixWorld)));
  const joined=mergeGeometries(copies);copies.forEach(g=>g.dispose());
  if(!joined)continue;
  const mesh=new T.Mesh(joined,material);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  parts.forEach(o=>{o.geometry.dispose();o.removeFromParent();});
 }
}
function workshop(name:string){
 const root=new T.Group();root.name=name;
 const matte=(color:number,roughness=.84)=>new T.MeshStandardMaterial({color,roughness});
 const add=(geo:T.BufferGeometry,material:T.Material,x=0,y=0,z=0,parent=root)=>{
  const mesh=new T.Mesh(geo,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 };
 const oval=(material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,parent=root)=>{
  const mesh=add(new T.SphereGeometry(1,14,9),material,x,y,z,parent);mesh.scale.set(w,h,d);return mesh;
 };
 const roundedWing=(outline:T.Vector2[],material:T.Material,x=0,y=0,z=0)=>{
  const g=new T.ExtrudeGeometry(new T.Shape(outline),{depth:.09,steps:1,bevelEnabled:true,bevelThickness:.1,bevelSize:.12,bevelSegments:2,curveSegments:7}).rotateX(Math.PI/2);
  return add(g,material,x,y,z);
 };
 return {root,matte,add,oval,roundedWing};
}
export function cartoonBoardingPlane(){
 const {root,matte,add,oval,roundedWing}=workshop('Tirana:illustrated-transport-plane');
 const shell=matte(cream),trim=matte(coral),seam=matte(ochre),canopy=matte(ink),blade=matte(0x514f4a);
 const hull=new T.LatheGeometry([ [0,-7.4],[.43,-7.15],[.95,-6.45],[1.38,-5.45],[1.56,-4.25],
  [1.58,-1.8],[1.55,1.8],[1.44,3.9],[1.12,5.1],[.67,6.1],[.3,6.7],[0,7] ].map(([x,y])=>new T.Vector2(x,y)),24).rotateX(Math.PI/2);
 add(hull,shell);
 for(const side of [-1,1]){
  roundedWing([[.75*side,-2.7],[4.8*side,-2.3],[8.8*side,-1.08],[9.4*side,-.3],[9.35*side,.2],[8.7*side,.4],[.9*side,1.15]].map(([x,z])=>new T.Vector2(x,z)),trim,0,-.27);
  roundedWing([[.2*side,4.85],[3.7*side,5.68],[3.82*side,6.06],[3.28*side,6.24],[.2*side,6.12]].map(([x,z])=>new T.Vector2(x,z)),trim,0,.53);
  oval(canopy,side*.66,.73,-5.83,.42,.31,.54).rotation.y=-side*.36;
  for(const z of [-3.7,-2.65,-1.6,-.55,.5,1.55,2.6])oval(canopy,side*(z>2?1.494:1.532),.49,z,.045,.23,.28);
  oval(shell,side*3.6,-.42,-2.01,.6,.55,1.32);
  const rotor=new T.Group();rotor.name='illustrated-propeller';rotor.position.set(side*3.6,-.42,-3.31);root.add(rotor);
  for(let i=0;i<3;i++){
   const petal=new T.Group();petal.rotation.z=i*2*Math.PI/3;rotor.add(petal);
   oval(blade,0,.73,0,.16,.78,.075,petal);
   oval(seam,0,1.36,0,.10,.16,.075,petal);
  }
  oval(seam,0,0,-.06,.19,.19,.25,rotor);
  batchPaint(rotor);
 }
 oval(trim,0,1.62,5.32,.15,1.17,.94).rotation.x=.34;
 batchPaint(root,true);root.visible=false;return root;
}

export function cartoonCivilHelicopter(){
 const {root,matte,oval}=workshop('Tirana:illustrated-civilian-helicopter');
 const shell=matte(cream),warm=matte(0xc98565),glass=matte(ink),blade=matte(0x565b62);
 oval(shell,0,.28,-.68,1.29,1.13,2.05);
 oval(glass,0,.54,-1.76,1.13,.74,1.19);
 oval(warm,0,.82,1.75,.37,.40,2.75).rotation.x=-.12;
 oval(shell,0,1.3,3.91,.19,.69,.58).rotation.x=-.48;
 for(const x of [-.96,.96]){
  oval(blade,x,-.69,-.58,.095,.09,1.88);
  oval(shell,x*.7,-.39,-.28,.10,.10,.10);
  oval(blade,x*.81,-.41,.30,.10,.32,.14).rotation.z=x*.52;
  oval(blade,x*.81,-.41,-1.17,.10,.32,.14).rotation.z=x*.52;
 }
 oval(shell,0,1.49,-.4,.20,.46,.20);
 const rotor=new T.Group();rotor.name='rotor-pivot';rotor.userData.spinAxis=[0,1,0];rotor.position.set(0,1.78,-.4);root.add(rotor);
 for(let i=0;i<3;i++){
  const arm=new T.Group();arm.rotation.y=i*2*Math.PI/3;rotor.add(arm);oval(blade,2.0,0,0,1.76,.065,.17,arm);
 }
 oval(warm,0,.07,0,.27,.14,.27,rotor);
 batchPaint(rotor);batchPaint(root,true);
 return root;
}

export function cartoonLanaCraft(){
 const {root,matte,add,oval}=workshop('Tirana:illustrated-river-craft');
 const shell=matte(cream),trim=matte(moss),seat=matte(coral),navy=matte(ink);
 const hull=new T.Shape();
 hull.moveTo(0,-1.4);hull.bezierCurveTo(.47,-1.37,.61,-1.04,.57,-.55);
 hull.bezierCurveTo(.52,.35,.36,1.24,0,1.66);hull.bezierCurveTo(-.36,1.24,-.52,.35,-.57,-.55);
 hull.bezierCurveTo(-.61,-1.04,-.47,-1.37,0,-1.4);
 add(new T.ExtrudeGeometry(hull,{depth:.34,bevelEnabled:true,bevelThickness:.12,bevelSize:.09,
   bevelSegments:2,curveSegments:7}).rotateX(-Math.PI/2).rotateY(Math.PI),shell);
 oval(trim,0,.32,.57,.48,.24,1.06);
 oval(seat,0,.52,-.45,.30,.19,.61);
 oval(navy,0,.65,.48,.14,.29,.21).rotation.x=-.28;
 oval(navy,0,.82,.48,.35,.065,.058);
 return root;
}

/** Airfoil-like silhouette only: existing game grip endpoints are sewn into
 * the two rounded edges, so lines stay connected through the unfold pose. */
export function cartoonCanopy(){
 const samples=[
  [0,-.04,-1.09,.85],[.80,-.22,-1.03,.87],[1.70,-.48,-.94,.98],[2.76,-.72,-.79,1.08],[3.21,-.94,-.57,1.01]
 ];
 const stations=[-3.21,-3.05,-2.76,-2.4,-2.05,-1.7,-1.25,-.8,-.4,0,.4,.8,1.25,1.7,2.05,2.4,2.76,3.05,3.21];
 const sides=16,positions:number[]=[],colors:number[]=[],index:number[]=[];
 const light=new T.Color(0xffdfa9),rust=new T.Color(0xc78564),blush=new T.Color(0xe3ad7a);
 for(let i=0;i<stations.length;i++){
  const x=stations[i],u=Math.abs(x),j=Math.min(samples.length-2,Math.max(0,samples.findIndex(s=>s[0]>=u)-1));
  const a=samples[j],b=samples[j+1],t=(u-a[0])/(b[0]-a[0]);
  const [y,front,rear]=a.slice(1).map((n,k)=>T.MathUtils.lerp(n,b[k+1],t));
  const radius=(rear-front)/2,mid=(rear+front)/2;
  const shade=u>2.4?rust:u>1.25?blush:light;
  for(let n=0;n<=sides;n++){
   const angle=n/sides*2*Math.PI,c=Math.cos(angle),s=Math.sin(angle);
   const end=Math.max(.05,1-u/3.27),height=s>0?.24:.10;
   positions.push(x,y+s*height*(end*.7+.3),mid+c*radius);
   const brightness=s>=0?1:.81;
   colors.push(shade.r*brightness,shade.g*brightness,shade.b*brightness);
   if(i<stations.length-1&&n<sides){
    const p=i*(sides+1)+n;
    index.push(p,p+1,p+sides+1,p+sides+1,p+1,p+sides+2);
   }
  }
 }
 // Seal the two outer ends without moving attachment vertices.
 for(const end of [0,stations.length-1]){
  const p=end*(sides+1),center=positions.length/3;
  positions.push(stations[end],samples.at(-1)![1],(samples.at(-1)![2]+samples.at(-1)![3])/2);
  colors.push(rust.r*.88,rust.g*.88,rust.b*.88);
  for(let n=0;n<sides;n++)if(end===0)index.push(center,p+n+1,p+n);else index.push(center,p+n,p+n+1);
 }
 const geo=new T.BufferGeometry().setIndex(index).setAttribute('position',new T.Float32BufferAttribute(positions,3))
   .setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide}));
 mesh.name='Illustrated parachute sail';return mesh;
}
