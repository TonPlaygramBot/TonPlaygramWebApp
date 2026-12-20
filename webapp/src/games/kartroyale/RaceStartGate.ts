import * as T from 'three';
import type {Track} from './simulation.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import {trackSurface} from './tyreBarrierCore.mjs';

// Clip against the actual asphalt at the start. At a tapered join the
// centreline width alone would leave the last square under the kerb.
function stripeHalfWidth(track:Track){
  const p=track.points[0],s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  let half=(p.width??track.width)/2;
  for(const polygon of trackSurface(track).polygons)for(const ring of polygon){
    for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i];
      const ax=a[0]-p.x,az=a[1]-p.z,bx=b[0]-p.x,bz=b[1]-p.z;
      const z=ax*s+az*c,end=bx*s+bz*c;
      if(Math.min(z,end)>1||Math.max(z,end)<-1)continue;
      const x=ax*c-az*s,dx=bx*c-bz*s-x;
      const t=(limit:number)=>Math.min(1,Math.max(0,(limit-z)/(end-z)));
      const left=x+dx*(end===z?0:t(-1)),right=x+dx*(end===z?1:t(1));
      if(left*right<=0)return 0;
      half=Math.min(half,Math.abs(left),Math.abs(right));
    }
  }
  return Math.max(0,half-.42);
}

function roadPaint(track:Track){
  const width=2*stripeHalfWidth(track);
  if(width<1)return;
  const cols=Math.ceil(width/.56),size=width/cols;
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(size,size).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({roughness:.88,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),cols*2);
  mesh.name='Timing stripe';
  const m=new T.Matrix4(),light=new T.Color('#e8e5d9'),dark=new T.Color('#24292a');
  for(let row=0;row<2;row++)for(let i=0;i<cols;i++){
    const index=cols*row+i;
    mesh.setMatrixAt(index,m.makeTranslation((i+.5)*size-width/2,ROAD_SURFACE_Y+.002,(row-.5)*size));
    mesh.setColorAt(index,(row+i)%2?light:dark);
  }
  mesh.receiveShadow=true;
  return mesh;
}

function banner(width:number,anisotropy:number){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');
  const h=canvas.height=128,w=canvas.width=Math.round(width*h);
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.fillStyle='#091d27';
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#c4fa41';
  ctx.fillRect(0,0,w,6);
  ctx.fillRect(0,h-6,w,6);
  const inset=width>8?120:82;
  for(const side of [-1,1]){
    ctx.save();
    ctx.translate(side<0?w:0,0);
    ctx.transform(side,0,-.34*side,1,0,0);
    for(let i=0;i<3;i++){
      ctx.fillStyle=['#c4fa41','#79b534','#436630'][i];
      ctx.fillRect(32+i*inset*.27,10,inset*.17,h-20);
    }
    ctx.restore();
  }
  ctx.textAlign='center';
  ctx.fillStyle='#f4f6ef';
  ctx.font='italic 900 83px Arial, sans-serif';
  ctx.fillText('TIRANA RACING STREETS',w/2,93,w-2*inset-28);
  const map=new T.CanvasTexture(canvas);
  map.userData.ephemeral=true;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=Math.min(4,anisotropy);
  const geometry=new T.PlaneGeometry(width,1),material=new T.MeshBasicMaterial({map,toneMapped:false});
  const faces=new T.Group();
  for(const side of [-1,1]){
    const sign=new T.Mesh(geometry,material);
    sign.position.set(0,5.65,side*.36);
    sign.rotation.y=side<0?Math.PI:0;
    faces.add(sign);
  }
  return faces;
}

function frame(width:number){
  const pieces:{matrix:T.Matrix4;color:string}[]=[];
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:string,angle=0)=>{
    const matrix=new T.Matrix4().makeRotationZ(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
    pieces.push({matrix,color});
  };
  const steel='#39454e',trim='#8396a0',black='#151d23',lime='#baf52f';
  box(0,5.65,0,width+2.5,1.1,.7,black);
  box(0,4.74,0,2.28,.71,.5,black);
  box(0,4.39,0,2.28,.04,.53,trim);
  for(const side of [-1,1]){
    const x=side*(width/2+1);
    for(const dz of [-.24,.24]){
      for(const dx of [-.21,.21])box(x+dx,2.9,dz,.09,4.4,.09,trim);
      for(let j=0;j<7;j++)box(x,1.2+j*.59,dz,.067,.71,.058,steel,(j%2?1:-1)*.59);
    }
    box(x,.5,0,.56,1,.63,black);
    box(x,.87,0,.57,.14,.65,lime);
    box(x,5.65,0,.26,1.12,.73,steel);
    for(let j=0;j<3;j++)box((j-1)*.72,4.96,side*.38,.61,.06,.26,steel);
  }
  const frame=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({metalness:.47,roughness:.52}),pieces.length);
  frame.name='Start truss';
  pieces.forEach(({matrix,color},i)=>{frame.setMatrixAt(i,matrix);frame.setColorAt(i,new T.Color(color));});
  frame.castShadow=frame.receiveShadow=true;
  return frame;
}

/** Display the existing launch clock. No separate timer, light or race logic. */
export class RaceStartGate {
  readonly group=new T.Group();
  private readonly lamps=new T.InstancedMesh(new T.CircleGeometry(.223,24),new T.MeshBasicMaterial({toneMapped:false}),6);
  private phase=-1;

  constructor(track:Track,anisotropy=1){
    const p=track.points[0],width=p.width??track.width;
    this.group.name='Race start and finish';
    this.group.position.set(p.x,surfaceHeight(track,p.x,p.z),p.z);
    this.group.rotation.y=p.yaw;
    const stripe=roadPaint(track),sign=banner(width,anisotropy);
    if(stripe)this.group.add(stripe);
    if(sign)this.group.add(sign);
    this.lamps.name='Start signals';
    const m=new T.Matrix4();
    for(let i=0;i<6;i++){
      const side=i<3?-1:1;
      this.lamps.setMatrixAt(i,m.makeRotationY(side<0?Math.PI:0).setPosition(side*(i%3-1)*.72,4.71,side*.254));
    }
    this.group.add(frame(width),this.lamps);
    this.update('idle',0,0);
  }

  update(state:string,remaining:number,elapsed:number){
    const phase=state==='countdown'?Math.max(0,Math.min(3,4-Math.ceil(remaining))):
      state==='racing'&&elapsed<1.6?4:0;
    if(phase===this.phase)return;
    this.phase=phase;
    const color=new T.Color();
    for(let i=0;i<6;i++){
      this.lamps.setColorAt(i,color.set(phase===4?'#44ff8a':i%3<phase?'#ff3024':'#384247'));
    }
    this.lamps.instanceColor!.needsUpdate=true;
  }
}
