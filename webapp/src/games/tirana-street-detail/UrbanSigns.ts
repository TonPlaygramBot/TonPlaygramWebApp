import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {URBAN_SIGNS,type UrbanSignRow} from './urbanSignsData.mjs';

type Site={x:number;z:number;row:UrbanSignRow};
type Nearby=(viewer:{x:number;z:number},radius:number,limit:number)=>Site[];
type Batch=T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
const limit=24;
const kinds=[...new Set(URBAN_SIGNS.map(row=>row[3]))].sort();
const tile=256,cols=2,rows=Math.ceil(kinds.length/cols);
const margin=16,side=tile-2*margin;
const tileX=(i:number)=>tile*(i%cols)+margin;
const tileY=(i:number)=>tile*Math.floor(i/cols)+margin;
const metalU=1/cols; // White gutter between the first two columns.

// Original vector artwork in sign-local coordinates. The metal outline is
// in the geometry, so the back of a plate never mirrors a front pictogram.
function paint(c:CanvasRenderingContext2D,kind:string,index:number){
  c.save();
  c.translate(tileX(index),tileY(index));c.scale(side/tile,side/tile);
  const white='#f6f6ef',red='#cc1e26',ink='#121c27';
  const polygon=(color:string,...points:number[])=>{
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fillStyle=color;c.fill();
  };
  const circle=(x:number,y:number,r:number,color:string)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  };
  c.fillStyle=white;c.fillRect(-3,-3,262,262);
  if(kind==='stop'){
    polygon(red,79,8,177,8,248,79,248,177,177,248,79,248,8,177,8,79);
    c.fillStyle=white;c.font='900 81px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText('STOP',128,134,220);
  }else if(kind==='give_way'){
    polygon(red,6,5,250,5,128,247);
    polygon(white,51,33,205,33,128,186);
  }else if(kind.startsWith('speed')){
    circle(128,128,125,red);circle(128,128,99,white);
    c.fillStyle=ink;c.font='bold 127px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText(kind.slice(5),128,136,165);
  }else{
    const blue=c.createLinearGradient(0,0,0,256);
    blue.addColorStop(0,'#1063ba');blue.addColorStop(1,'#083a89');
    c.fillStyle=blue;c.fillRect(7,7,242,242);
    if(kind==='oneway'){
      polygon(white,128,24,221,127,166,127,166,225,90,225,90,127,35,127);
    }else{
      polygon(white,128,21,238,222,18,222);
      for(let i=-2;i<=2;i++){
        const x=128+i*34;
        polygon(ink,x-11,200,x+9,200,x+12+i*6,219,x-16+i*6,219);
      }
      // Head, forward arm, trailing arm and legs straddling the zebra.
      circle(120,87,12,ink);
      polygon(ink,115,101,133,99,161,119,164,148,154,149,151,126,141,119,144,145,
        165,185,153,191,132,156,119,174,94,194,86,183,108,162,119,140,117,124,
        105,141,84,148,80,139,98,131);
    }
  }
  for(const y of [58,198]){
    circle(128,y+1,3.4,'#0006');circle(128,y,2.5,'#c5cece');circle(128,y-1,1,'#fff');
  }
  c.restore();
}

function atlas(){
  const canvas=document.createElement('canvas');
  canvas.width=tile*cols;canvas.height=tile*rows;
  const c=canvas.getContext('2d');
  if(!c)throw Error('Urban sign canvas unavailable');
  c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);
  kinds.forEach((kind,i)=>paint(c,kind,i));
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.name='Tirana · pedestrian and regulatory sign artwork';
  return map;
}

function outline(kind:string,r:number){
  const s=new T.Shape();
  if(kind==='stop'){
    const radius=r/Math.cos(Math.PI/8);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4+Math.PI/8,x=radius*Math.cos(a),y=radius*Math.sin(a);
      if(i===0)s.moveTo(x,y);else s.lineTo(x,y);
    }
  }else if(kind.startsWith('speed'))s.absarc(0,0,r,0,Math.PI*2,false);
  else if(kind==='give_way'){s.moveTo(-r,r);s.lineTo(r,r);s.lineTo(0,-r);}
  else{
    const a=r-.035;
    s.moveTo(-a,-r);s.lineTo(a,-r);s.quadraticCurveTo(r,-r,r,-a);
    s.lineTo(r,a);s.quadraticCurveTo(r,r,a,r);
    s.lineTo(-a,r);s.quadraticCurveTo(-r,r,-r,a);
    s.lineTo(-r,-a);s.quadraticCurveTo(-r,-r,-a,-r);
  }
  s.closePath();
  return s;
}

// Front, rolled edge, dull rear, two mounting channels and flanged post
// share one instance transform per site. Keep the base tucked
// under the three different road/sidewalk profiles and terrain offsets.
function buildSign(kind:string,slot:number){
  const radius=kind==='stop'?.4:.375,centre=2.69;
  const plate=new T.ExtrudeGeometry(outline(kind,radius),{
    depth:.029,bevelThickness:.004,bevelSize:.004,bevelSegments:1,curveSegments:kind.startsWith('speed')?16:3
  });
  const pieces:T.BufferGeometry[]=[];
  function finish(raw:T.BufferGeometry,tint:number,art=false){
    const geometry=raw.index?raw.toNonIndexed():raw;
    if(geometry!==raw)raw.dispose();
    geometry.clearGroups();
    const p=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv');
    const color=new T.BufferAttribute(new Float32Array(p.count*3),3),metal=new T.Color(tint);
    for(let i=0;i<p.count;i++){
      if(art&&normal.getZ(i)>.999){
        const x=.5+p.getX(i)/(2*radius),y=.5-p.getY(i)/(2*radius);
        uv.setXY(i,(tileX(slot)+x*side)/(tile*cols),1-(tileY(slot)+y*side)/(tile*rows));
        color.setXYZ(i,1,1,1);
      }else{
        uv.setXY(i,metalU,1-5/(rows*tile));
        const k=p.getY(i)<.31&&!art ? .55 : 1;
        color.setXYZ(i,metal.r*k,metal.g*k,metal.b*k);
      }
    }
    geometry.setAttribute('color',color);
    pieces.push(geometry);
    return geometry;
  }
  finish(plate,0xa4abad,true).translate(0,centre,.067);
  const profile=[
    [.085,-.14],[.085,.25],[.09,.26],[.09,.293],[.064,.31],[.045,.34],
    [.045,2.49],[.059,2.5],[.059,2.54],[.045,2.55],
    [.045,2.83],[.059,2.84],[.059,2.88],[.045,2.89],[.045,2.94],[0,2.954]
  ];
  finish(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),8),0x9fa8ac);
  for(const y of [-.17,.17]){
    const width=kind==='give_way'&&y<0?.14:.51;
    finish(new T.BoxGeometry(width,.042,.04).translate(0,centre+y,.045),0x687679);
    // Seat a steel saddle on the back of each collar. Both studs end
    // at the channel. Even the short lower triangle retains a clear rim.
    finish(new T.BoxGeometry(.138,.029,.007).translate(0,centre+y,-.0625),0x869194);
    for(const x of [-.061,.061]){
      finish(new T.CylinderGeometry(.004,.004,.091,5,1,true)
        .rotateX(Math.PI/2).translate(x,centre+y,-.0205),0x596265);
      finish(new T.CylinderGeometry(.008,.008,.009,6)
        .rotateX(Math.PI/2).translate(x,centre+y,-.0705),0xbac3c5);
    }
  }
  const result=mergeGeometries(pieces,false)!;
  pieces.forEach(piece=>piece.dispose());
  return result;
}

export class UrbanSigns {
  readonly group=new T.Group();
  private readonly batches=new Map<string,Batch>();
  private readonly skin=new T.MeshStandardMaterial({map:atlas(),vertexColors:true,metalness:.14,roughness:.49});
  private readonly matrix=new T.Matrix4();
  private last:Site[]=[];
  private disposed=false;

  constructor(private readonly near:Nearby){
    this.group.name='Tirana:archived pedestrian and regulatory signs';
    this.group.visible=false;
    // Follow the same street-light schedule as the name plates. Only the
    // enamel reflects the print. Rear plates, poles and bolts sample the
    // centre gutter, a full margin clear of any artwork, even on the bevel.
    this.skin.emissiveMap=this.skin.map;
    this.skin.emissive.set(0xffffff);
    this.skin.emissiveIntensity=.15;
    this.skin.userData.environmentLight='street';
    this.skin.userData.nightIntensity=.46;
    this.skin.customProgramCacheKey=()=> 'tirana-regulatory-enamel-metal-v2';
    this.skin.onBeforeCompile=shader=>{
      // Printed enamel keeps the existing lighting and PBR settings.
      // The same full-width gutter mask applies only to unprinted metal.
      const metal=`(1.0-step(${margin/(2*tile*cols)},abs(vMapUv.x-${metalU})))`;
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.72,${metal});`)
        .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          metalnessFactor=mix(metalnessFactor,.36,${metal});`)
        .replace('#include <emissivemap_fragment>',`
          float enamel=step(${margin/(2*tile*cols)},abs(vMapUv.x-${metalU}));
          totalEmissiveRadiance*=diffuseColor.rgb*enamel;
        `);
    };
    kinds.forEach((kind,i)=>{
      const mesh=new T.InstancedMesh(buildSign(kind,i),this.skin,limit);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.name='Urban sign · '+kind;
      mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.visible=false;mesh.count=0;
      this.batches.set(kind,mesh);this.group.add(mesh);
    });
  }

  update(viewer:{x:number;z:number},battery=false){
    if(this.disposed)return;
    const sites=this.near(viewer,battery?64:115,battery?limit/2:limit);
    if(sites.length===this.last.length&&sites.every(s=>this.last.includes(s)))return;
    this.last=sites;
    this.group.visible=!!sites.length;
    for(const mesh of this.batches.values())mesh.count=0;
    for(const {x,z,row} of sites){
      const mesh=this.batches.get(row[3]);
      if(!mesh)continue;
      this.matrix.makeRotationY(row[4]).setPosition(x,0,z);
      mesh.setMatrixAt(mesh.count++,this.matrix);
    }
    for(const mesh of this.batches.values()){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }

  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.last=[];
    this.group.removeFromParent();
    for(const mesh of this.batches.values()){
      mesh.dispose();mesh.geometry.dispose();
    }
    this.batches.clear();
    this.skin.map?.dispose();this.skin.dispose();
  }
}
