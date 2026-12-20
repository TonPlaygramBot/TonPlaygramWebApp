import { cafeWalls, parkHedges } from './parkEdges.mjs';
import * as T from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LANDMARK_DATA } from '../../tirana-city-source/landmarkData.mjs';

// City coordinates in metres. See docs/tirana27-revolucion-park-frontages.md
// for the OpenStreetMap source IDs and street-level photo references.
type XZ = [number, number];
type XYZ = [number, number, number];
const {sin,cos,PI} = Math;
const tau=2*PI;
const ivory=0xf9eed7, iron=0x283839, brass=0xc09a65, walnut=0x865136;

// A shared cutout atlas keeps the lacy edges of the tree crowns and the
// small leaves of the hedge in the same static draw as the terrace.
function gardenAtlas() {
  if (typeof document==='undefined') return null;
  const c=document.createElement('canvas');
  c.width=512;
  c.height=512;
  const ctx=c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,48,48);
  let seed=904;
  function random() {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  // Branches overlap in the centre, with small sky gaps at the silhouette.
  for (let k=0;k<56;k++) {
    const angle=k*2.4, span=52+random()*48;
    const x=256+span*cos(angle), y=145+span*sin(angle);
    ctx.strokeStyle='#786948';
    ctx.lineWidth=1.6;
    ctx.beginPath();
    ctx.moveTo(256,160);
    ctx.lineTo(x,y);
    ctx.stroke();
    for (let j=0;j<80;j++) {
      const a=random()*tau, r=Math.sqrt(random())*39;
      const light=Math.round(108+random()*132);
      ctx.fillStyle='rgb('+light+','+(light+12)+','+(light-14)+')';
      ctx.beginPath();
      ctx.ellipse(x+r*cos(a),y+r*sin(a),4+random()*6,2+random()*2,a+.7,0,tau);
      ctx.fill();
    }
  }
  const glass=ctx.createLinearGradient(0,398,0,511);
  glass.addColorStop(0,'#a1b5b9');
  glass.addColorStop(.4,'#506368');
  glass.addColorStop(1,'#263733');
  ctx.fillStyle=glass;
  ctx.fillRect(0,398,512,114);
  for(let x=14;x<510;x+=39) {
    ctx.fillStyle='#20302d';
    ctx.fillRect(x,423,30,89);
    ctx.fillStyle='#eaac68';
    ctx.fillRect(x+4,428,22,3);
    ctx.fillStyle='#937252';
    ctx.fillRect(x+2,478,25,5);
    ctx.fillRect(x+12,482,3,22);
  }
  ctx.fillStyle='#c2e3e51f';
  for (let x=10;x<480;x+=59) ctx.fillRect(x,399,16,113);
  ctx.fillStyle='#23342d';
  ctx.fillRect(0,294,512,90);
  ctx.fillStyle='#ffeec8';
  ctx.textAlign='center';
  ctx.font='bold 50px Georgia, serif';
  ctx.fillText('LULISHTE 1 MAJ',256,356,462);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=2;
  return map;
}

function foliage() {
  const ico=new T.IcosahedronGeometry(1,0);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  const leaves=mergeVertices(ico);
  leaves.computeVertexNormals();
  ico.dispose();
  return leaves;
}

// Bake each garden into its own cullable draw. Reuse primitive templates,
// including their indices, instead of keeping a mesh per chair or leaf.
class Garden {
  private vertices:number[]=[];
  private colors:number[]=[];
  private coords:number[]=[];
  private normals:number[]=[];
  private indices:number[]=[];
  private rgb=new T.Color();
  private matrix=new T.Matrix4();
  private normalMatrix=new T.Matrix3();
  private pos=new T.Vector3();
  private size=new T.Vector3();
  private up=new T.Vector3(0,1,0);
  private turn=new T.Quaternion();
  private cube=new T.BoxGeometry();
  private cylinder=new T.CylinderGeometry(1,1,1,7);
  private leaves=foliage();
  private seed=125;
  random() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
    return this.seed/4294967296;
  }
  private place(shape:T.BufferGeometry,rgb:number,here:XYZ,dims:XYZ,yaw:number|null=0) {
    if (yaw!==null) this.turn.setFromAxisAngle(this.up,yaw);
    this.matrix.compose(this.pos.set(...here),this.turn,this.size.set(...dims));
    this.normalMatrix.getNormalMatrix(this.matrix);
    const {position,normal}=shape.attributes, base=this.vertices.length/3;
    this.rgb.setHex(rgb);
    for (let i=0;i<position.count;i++) {
      const p=this.pos.fromBufferAttribute(position,i).applyMatrix4(this.matrix);
      this.vertices.push(p.x,p.y,p.z);
      this.coords.push(.043,.958);
      const n=p.fromBufferAttribute(normal,i).applyNormalMatrix(this.normalMatrix);
      this.normals.push(n.x,n.y,n.z);
      const light=.9+.1*n.y;
      this.colors.push(light*this.rgb.r,light*this.rgb.g,light*this.rgb.b);
      if (!shape.index) this.indices.push(base+i);
    }
    if (shape.index) for (let i=0;i<shape.index.count;i++) this.indices.push(base+shape.index.getX(i));
  }
  box(rgb:number,p:XYZ,size:XYZ,yaw=0) {this.place(this.cube,rgb,p,size,yaw);}
  tuft(rgb:number,p:XYZ,size:XYZ) {this.place(this.leaves,rgb,p,size,this.random()*tau);}
  disc(rgb:number,p:XYZ,r:number,h:number) {this.place(this.cylinder,rgb,p,[r,h,r]);}
  pole(rgb:number,a:XYZ,b:XYZ,r:number) {
    const delta=this.pos.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=delta.length();
    this.turn.setFromUnitVectors(this.up,delta.normalize());
    this.place(this.cylinder,rgb,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[r,length,r],null);
  }
  panel(shape:T.BufferGeometry,rgb:number) {
    this.place(shape,rgb,[0,0,0],[1,1,1]);
    shape.dispose();
  }
  // Local +Z is the outward face. Leaves are back-to-back and gently
  // tilted upward for the same diffuse response from either approach.
  card(at:XYZ,yaw:number,w:number,h:number,tint:number,band:'leaves'|'window'|'name',pitch=0) {
    const leaf=band==='leaves', base=this.vertices.length/3;
    const [u,v,du,dv]=leaf ? [.21875,.4375,.5625,.5625] :
      band==='window' ? [.01,.01,.98,.205] : [.01,.26,.98,.152];
    this.rgb.setHex(tint);
    const [x,y,z]=at;
    for (let i=0;i<4;i++) {
      const a=(i%2-.5)*w,b=((i>>1)-.5)*h;
      this.vertices.push(x+a*cos(yaw)+b*sin(yaw)*sin(pitch),y+b*cos(pitch),
        z-a*sin(yaw)+b*cos(yaw)*sin(pitch));
      this.normals.push(leaf?.36*sin(yaw):sin(yaw),leaf?.93:0,leaf?.36*cos(yaw):cos(yaw));
      this.colors.push(this.rgb.r,this.rgb.g,this.rgb.b);
      this.coords.push(u+i%2*du,v+(i>>1)*dv);
    }
    this.indices.push(base,base+1,base+2,base+1,base+3,base+2);
    if (leaf) this.indices.push(base+2,base+1,base,base+2,base+3,base+1);
  }
  mesh(name:string,map:T.Texture|null) {
    this.cube.dispose();
    this.cylinder.dispose();
    this.leaves.dispose();
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(this.coords,2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,map,alphaTest:.28}));
    mesh.receiveShadow=true;
    mesh.name=name;
    return mesh;
  }
}

function line(a:XZ,b:XZ) {
  const x=b[0]-a[0],z=b[1]-a[1],length=Math.hypot(x,z);
  const point=(along:number,y:number,out=0):XYZ=>[
    a[0]+(along*x-out*z)/length,y,a[1]+(along*z+out*x)/length
  ];
  return {point,length,yaw:Math.atan2(-z,x)};
}

function hedge(g:Garden,a:XZ,b:XZ,high:number,lamps=false) {
  const {point,length,yaw}=line(a,b);
  g.box(0x928571,point(length/2,.21),[length,.32,.57],yaw);
  g.box(0xbcb19a,point(length/2,.38),[length,.09,.64],yaw);
  g.box(0x234437,point(length/2,(high+.4)*.5),[length,high-.4,.69],yaw);
  const count=Math.ceil(length/.43);
  for(let i=0;i<count;i++) {
    const d=(i+.5)*length/count;
    const green=[0x9ab96a,0x7bab5d,0x97b267,0xa9bd75][i%4];
    g.card(point(d,high-.06),yaw,.85,.84,green,'leaves',1.4);
    for (const side of [-1,1]) {
      const rows=high>1.3 ? 3 : 1;
      const h=(high-.4)/rows;
      for(let j=0;j<rows;j++) {
        const y=.4+(j+.5)*h;
        g.card(point(d,y,side*(.39+g.random()*.06)),yaw+(side<0 ? PI:0)+g.random()*.23-.115,
          .74,h+.33,green,'leaves',g.random()*.13);
      }
    }
  }
  if (lamps) for (let d=2;d<length-1;d+=4.8) {
    g.disc(iron,point(d,high+.23),.036,.61);
    g.disc(brass,point(d,high+.47),.116,.08);
    g.tuft(0xfbe9bc,point(d,high+.66),[.215,.215,.215]);
  }
}

function tree(g:Garden,x:number,z:number,h:number) {
  const bark=0x85745b;
  g.disc(0x554936,[x,.26,z],.31,.52);
  g.pole(bark,[x,.2,z],[x+.22,h*.52,z-.11],.22);
  for(let i=0;i<7;i++) {
    const a=i*2.4,r=h*(.17+.1*g.random());
    const tip:XYZ=[x+r*cos(a),h*(.55+.045*i),z+r*sin(a)];
    const fork:XYZ=[x+.16+r*.46*cos(a),tip[1]-.95,z+r*.46*sin(a)];
    g.pole(i%2 ? 0xa29479 : bark,[x+.13,h*(.32+.03*i),z],fork,.107);
    g.pole(bark,fork,tip,.074);
    for(let k=0;k<3;k++){
      const tone=[0x699253,0x92b161,0xb1c568][k];
      const t=a+k*2.1;
      const spray:XYZ=[tip[0]+.76*cos(t),tip[1]+.47*k,tip[2]+.76*sin(t)];
      g.card(spray,t,h*.4,2.67,tone,'leaves',.34);
      g.card(spray,t+1.4,h*.37,2.84,tone,'leaves',-.46);
      g.card(spray,t-.54,h*.36,h*.34,tone,'leaves',1.33);
    }
  }
}

// Two slatted chairs and a small marble table. The pole is slightly aft of
// the table so the cup and saucer remain visible at walking height.
function table(g:Garden,x:number,z:number,yaw:number,paint:number,shade=false) {
  const at=(u:number,h:number,v:number):XYZ=>[x+u*cos(yaw)+v*sin(yaw),h,z-u*sin(yaw)+v*cos(yaw)];
  g.disc(iron,at(0,.14,0),.25,.06);
  g.disc(iron,at(0,.49,0),.05,.72);
  g.disc(brass,at(0,.825,0),.43,.044);
  g.disc(ivory,at(0,.857,0),.43,.038);
  g.disc(0xfafafa,at(.17,.891,.13),.113,.023);
  g.disc(0xfafafa,at(.17,.945,.13),.068,.09);
  g.disc(0x543322,at(.17,.992,.13),.055,.006);
  for (const side of [-1,1]) {
    for(const i of [-1,1]) for(const j of [-1,1])
      g.box(iron,at(side*(.82+.18*i),i===1?.59:.33,.19*j),[.034,i===1?1:.48,.034],yaw);
    g.box(paint,at(side*.82,.56,0),[.47,.06,.51],yaw);
    for(let i=0;i<3;i++)g.box(paint,at(side*1.008,.8+i*.115,0),[.047,.083,.51],yaw);
  }
  if(!shade)return;
  const top=at(0,3.01,-.37);
  g.disc(walnut,at(0,1.57,-.37),.042,2.98);
  g.disc(iron,at(0,.175,-.37),.22,.12);
  const rim=(i:number)=>at(1.85*cos(i*tau/8),2.57,-.37+1.85*sin(i*tau/8));
  for (let i=0;i<8;i++){
    const a=rim(i),b=rim(i+1);
    g.pole(brass,a,top,.02);
    const edge=line([a[0],a[2]],[b[0],b[2]]);
    g.box(ivory,edge.point(edge.length*.5,2.489),[edge.length,.16,.035],edge.yaw);
    const sail=new T.BufferGeometry();
    sail.setAttribute('position',new T.Float32BufferAttribute([...a,...top,...b,...a,...b,...top],3));
    sail.computeVertexNormals();
    g.panel(sail,i%2 ? ivory : 0xe4d7bc);
  }
}

// The district uses a reduced city layer. Face the garden along the mapped
// commercial wall of 660616280 without encroaching on the customer path.
function gardenCafe(g:Garden) {
  const face=line([548.24,160.84],[546.17,154.67]);
  const mid=face.length/2;
  g.card(face.point(mid,1.54,.17),face.yaw,6.15,2.83,0xffffff,'window');
  for (let k=0;k<6;k++) g.box(iron,face.point(mid+(k-2.5)*1.23,1.56,.22),[.09,2.92,.14],face.yaw);
  for (const y of [.21,2.65]) g.box(iron,face.point(mid,y,.23),[6.24,.1,.14],face.yaw);
  g.box(0x273b32,face.point(mid,3.37,.28),[5.22,.88,.32],face.yaw);
  g.card(face.point(mid,3.38,.45),face.yaw,5.12,.81,0xffffff,'name');
  for (let k=0;k<21;k++) {
    const d=mid+(k-10)*.294;
    const shade=k%2 ? 0x355b47 : ivory;
    g.box(shade,face.point(d,2.85,.78),[.294,.068,1.34],face.yaw);
    g.box(shade,face.point(d,2.75,1.42),[.294,.21,.055],face.yaw);
  }
  const walls=cafeWalls;
  for (const [a,b] of walls) hedge(g,a,b,1.86,true);
  for (const [x,z] of [walls[0][1],walls[1][0],walls[5][1],walls[6][0]]) {
    g.box(0xe9e8dd,[x,1.34,z],[.54,2.56,.54]);
    g.box(0xb3b6ac,[x,.32,z],[.63,.46,.63]);
    g.box(0xf1f0ed,[x,2.67,z],[.69,.135,.69]);
  }
  for(const [x,z,h] of [[555.7,134.8,8.7],[565.2,136.1,9.9],[578.8,141.6,8.7],
    [568.1,159,9.1],[559.1,151.1,10.4],[544.3,137.5,8.9]])
    tree(g,x,z,h);
  // Pale paving with dark borders beneath the seating, clear of the route.
  for(const [x,z] of [[556.6,141],[557.9,146],[561.9,155.6],[563.5,161.1],[566.9,146.7]]) {
    g.box(0x94877b,[x,.078,z],[3.48,.038,3.36],.27);
    g.box(0xc8b9a4,[x,.101,z],[3.32,.024,3.2],.27);
    table(g,x,z,.27,walnut,true);
  }
}

function taivani(g:Garden) {
  // The gardens, curved building, basin and jets belong to CityRenderer.
  // This terrace follows the southern arc with a break beside the mature
  // canopy at (-80.57,338.21). Keep the mapped fountain walk beyond it.
  const seats:XZ[]=[[-100,343.3],[-95.6,341.4],[-91.1,339.9],[-86.2,339],[-76,338.5],[-71.5,339.4]];
  for(const [i,[x,z]] of seats.entries()) {
    const yaw=.36-i*.11;
    g.box(0xc3ab87,[x,.094,z],[4.29,.038,3.92],yaw);
    table(g,x,z,yaw,i<3 ? 0x249d91 : 0xd7922d,true);
  }
  for (const [a,b] of parkHedges) hedge(g,a,b,1.04);
  // East side faces the pedestrian approach from the boulevard.
  for (const z of [320.4,324.9]) {
    g.box(0xbfa681,[-70,.093,z],[4.24,.04,4.4]);
    table(g,-70,z,-PI/2,0x387e76,true);
  }
  // Use the span and height function of the shared Taivani ribbon in
  // CentralArchitecture so the red strips sit on its concrete face.
  const east:XZ[]=[[-82.7,292.06],[-79.49,296.36],[-77.27,300.99],[-75.69,305.6],[-75.13,308.23],
    [-74.61,310.63],[-74.15,315.67],[-74.39,320.89],[-75.54,326.11]];
  const edges=east.slice(1).map((p,i)=>line(east[i],p));
  const total=edges.reduce((sum,e)=>sum+e.length,0);
  for(const height of [.09,.84]) {
    let prior:XYZ|undefined;
    let run=0;
    for(const edge of edges) {
      const n=Math.ceil(edge.length/1.35);
      for(let j=0;j<=n;j++) {
        const along=edge.length*j/n;
        const arc=sin(PI*Math.min(1,(run+along)/total));
        const p=edge.point(along,.075+height+8.16*arc**.56,-.28-.38*arc);
        if (prior) g.pole(0xe2393d,prior,p,.051);
        prior=p;
      }
      run+=edge.length;
    }
  }
  // Low crossed ironwork along the southern edge of the existing pond.
  const pond=LANDMARK_DATA.fountain.p;
  for(let i=1;i<15;i++) {
    const a=pond[i-1], b=pond[i];
    const {point,length}=line([a[0],a[1]],[b[0],b[1]]);
    const n=Math.ceil(length/1.76);
    g.pole(iron,point(0,.79,.52),point(length,.79,.52),.022);
    for(let j=0;j<n;j++) {
      const d=length*j/n, end=length*(j+1)/n;
      g.pole(iron,point(d,.12,.52),point(d,.91,.52),.028);
      g.tuft(brass,point(d,.932,.52),[.056,.056,.056]);
      g.pole(iron,point(d,.17,.52),point(end,.77,.52),.015);
      g.pole(iron,point(d,.77,.52),point(end,.17,.52),.015);
    }
  }
}

export function createParkFrontages() {
  const group=new T.Group();
  group.name='Revolucion · park terraces';
  const cafe=new Garden(),park=new Garden();
  gardenCafe(cafe);
  taivani(park);
  const map=gardenAtlas();
  const patio=cafe.mesh('Lulishte “1 Maj” · hedges, gate and café',map);
  patio.userData={poi:3841889257,building:660616280,wall:1280985014};
  const terrace=park.mesh('Parku Rinia · Taivani terrace and pond railings',map);
  terrace.userData={building:236569963,fountain:233519336};
  group.add(patio,terrace);
  let disposed=false;
  return {group,dispose(){
    if (disposed) return;
    disposed=true;
    map?.dispose();
    for (const mesh of [patio,terrace]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    group.removeFromParent();
    group.clear();
  }};
}
