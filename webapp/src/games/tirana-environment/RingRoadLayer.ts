import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {DIRECTIONS,DIVIDERS,type DirectionBoard,type Divider} from './ringRoadData.mjs';
import {POST_X,POST_Z,DIVIDER_HALF_WIDTH,DIVIDER_HEIGHT} from './ringRoad.mjs';
import type {EnvironmentMaterials} from './EnvironmentMaterials';

type Viewer={x:number;z:number};
type Blocked=(x:number,z:number,radius:number)=>boolean;
const CELL=128;
const key=(x:number,z:number)=>Math.floor(x/CELL)*1024+Math.floor(z/CELL);
const bins=new Map<number,Divider[]>();
for(const d of DIVIDERS){
  const id=key((d[2]+d[4])/2,(d[3]+d[5])/2);
  if(!bins.has(id))bins.set(id,[]);
  bins.get(id)!.push(d);
}

// The broad heel, battered sides and narrow crown are a single extrusion.
// Each joint has a bevel and a darkened return instead of intersecting boxes.
function jersey(){
  const w=DIVIDER_HALF_WIDTH,h=DIVIDER_HEIGHT;
  const outline=[[-w,-.03],[w,-.03],[w,.18],[.142,.43],[.09,h-.03],[.066,h],
    [-.066,h],[-.09,h-.03],[-.142,.43],[-w,.18]];
  const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
  const g=new T.ExtrudeGeometry(shape,{depth:.97,bevelEnabled:true,bevelSegments:1,
    bevelSize:.006,bevelThickness:.012,curveSegments:1}).translate(0,0,-.485);
  const p=g.getAttribute('position'),normal=g.getAttribute('normal'),uv=g.getAttribute('uv');
  const color=new T.BufferAttribute(new Float32Array(3*p.count),3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    const shade=(.72+.28*T.MathUtils.smoothstep(y,.05,.58))*(Math.abs(z)>.49?.83:1);
    color.setXYZ(i,shade,shade,shade*.98);
    uv.setXY(i,Math.abs(normal.getZ(i))>.7?x*.6:z*1.65,Math.abs(normal.getY(i))>.7?x*.6:y*.6);
  }
  g.setAttribute('color',color);
  return g;
}

function backplate(){
  const parts:T.BufferGeometry[]=[new T.BoxGeometry(3.97,1.84,.083).translate(0,3.18,0)];
  for(const x of [-POST_X,POST_X]){
    parts.push(new T.CylinderGeometry(.061,.072,4,10).translate(x,1.99,POST_Z),
      new T.CylinderGeometry(.091,.093,.36,10).translate(x,.17,POST_Z));
  }
  for(const y of [2.65,3.64])parts.push(new T.BoxGeometry(3.76,.08,.053).translate(0,y,-.068));
  const g=mergeGeometries(parts,false);
  for(const part of parts)part.dispose();
  return g;
}

const W=512,H=240,COLS=4;
function paint(c:CanvasRenderingContext2D,[,,,,kind,labels,ref]:DirectionBoard){
  c.fillStyle='#075193';c.fillRect(0,0,W,H);
  c.strokeStyle='#f4f9ff';c.lineWidth=5;c.strokeRect(6,6,W-12,H-12);
  c.fillStyle='#edf7ff';c.textBaseline='middle';
  c.font='bold 31px Arial, sans-serif';
  if(ref){
    c.fillStyle=ref.startsWith('A')?'#14684c':'#14417b';c.fillRect(25,22,101,45);
    c.lineWidth=3;c.strokeRect(25,22,101,45);
    c.fillStyle='white';c.fillText(ref,34,46,84);
  }
  if(kind==='exit')c.fillText('DALJE',26,43);
  c.font='bold 50px Arial, sans-serif';
  labels.forEach((label,i)=>c.fillText(label,25,labels.length===1?132:109+i*66,345));
  // Exit nodes are on the approach. A board already on a ramp points along it.
  c.save();c.translate(435,122);if(kind==='exit')c.rotate(Math.PI/4);
  c.beginPath();c.moveTo(0,-59);c.lineTo(44,-12);c.lineTo(29,2);c.lineTo(11,-18);
  c.lineTo(11,59);c.lineTo(-11,59);c.lineTo(-11,-18);c.lineTo(-29,2);c.lineTo(-44,-12);
  c.closePath();c.fill();c.restore();
}

function batch(geometry:T.BufferGeometry,material:T.Material,count:number,name:string){
  const mesh=new T.InstancedMesh(geometry,material,count);
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}

/** The same road segments feed the local physics index. No requests or
 * canvas work until the viewer approaches a divided road or a sign. */
export class RingRoadLayer{
  readonly group=new T.Group();
  private concrete?:T.InstancedMesh;
  private posts?:T.InstancedMesh;
  private signs?:T.InstancedMesh;
  private atlas?:T.CanvasTexture;
  private matrix=new T.Matrix4();
  private lastX=Infinity;
  private lastZ=Infinity;
  private lastBattery?:boolean;
  private dead=false;

  constructor(private blocked?:Blocked){this.group.name='Tirana · Unaza';}

  private panels(source:EnvironmentMaterials){
    const m=source.create('rough_concrete',0xe2e1df);m.vertexColors=true;m.roughness=.93;
    const mesh=batch(jersey(),m,DIVIDERS.length,'Unaza · concrete median');
    this.group.add(mesh);
    return mesh;
  }

  private boards(){
    this.posts=batch(backplate(),new T.MeshStandardMaterial({color:0x9eadb6,roughness:.54,metalness:.5}),
      DIRECTIONS.length,'Unaza · aluminium signs');
    this.group.add(this.posts);
    if(typeof document==='undefined')return;
    const canvas=document.createElement('canvas');
    // Keep the entire atlas below 2048 px on mobile.
    canvas.width=W*COLS/2;canvas.height=H*Math.ceil(DIRECTIONS.length/COLS)/2;
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.scale(.5,.5);
    DIRECTIONS.forEach((row,i)=>{
      ctx.save();ctx.translate(i%COLS*W,Math.floor(i/COLS)*H);paint(ctx,row);ctx.restore();
    });
    this.atlas=new T.CanvasTexture(canvas);
    this.atlas.colorSpace=T.SRGBColorSpace;this.atlas.anisotropy=4;
    const material=new T.MeshStandardMaterial({map:this.atlas,roughness:.57,
      emissive:0xffffff,emissiveMap:this.atlas,emissiveIntensity:.14});
    const rows=Math.ceil(DIRECTIONS.length/COLS);
    material.onBeforeCompile=s=>{
      s.vertexShader='attribute vec2 boardTile;\n'+s.vertexShader.replace('#include <uv_vertex>',
        `#include <uv_vertex>
         vMapUv=boardTile+vMapUv/vec2(${COLS}.0,${rows}.0);
         vEmissiveMapUv=vMapUv;`);
    };
    const g=new T.PlaneGeometry(3.95,1.82).translate(0,3.18,.048);
    g.setAttribute('boardTile',new T.InstancedBufferAttribute(new Float32Array(DIRECTIONS.length*2),2));
    this.signs=batch(g,material,DIRECTIONS.length,'Unaza · destinations');
    this.group.add(this.signs);
  }

  update({x,z}:Viewer,battery:boolean,night:number,source:EnvironmentMaterials){
    if(this.dead)return;
    if(this.signs)(this.signs.material as T.MeshStandardMaterial).emissiveIntensity=.14+night*.33;
    if(this.lastBattery===battery&&Math.hypot(x-this.lastX,z-this.lastZ)<11)return;
    this.lastBattery=battery;this.lastX=x;this.lastZ=z;
    const range=battery?140:256;
    let panels=0,boards=0;
    for(let i=Math.floor((x-range)/CELL);i<=Math.floor((x+range)/CELL);i++){
      for(let j=Math.floor((z-range)/CELL);j<=Math.floor((z+range)/CELL);j++){
        const rows=bins.get(i*1024+j);
        if(!rows)continue;
        for(const [,,a,b,u,v] of rows){
          const cx=(a+u)/2,cz=(b+v)/2;
          if((x-cx)**2+(z-cz)**2>range*range)continue;
          const len=Math.hypot(u-a,v-b);
          if(this.blocked?.(cx,cz,len/2+.3))continue;
          this.concrete??=this.panels(source);
          const m=this.matrix.makeRotationY(Math.atan2(u-a,v-b)).setPosition(cx,0,cz);
          m.elements[8]*=len;m.elements[10]*=len;
          this.concrete.setMatrixAt(panels++,m);
        }
      }
    }
    for(let i=0;i<DIRECTIONS.length;i++){
      const [,cx,cz,yaw]=DIRECTIONS[i];
      if((x-cx)**2+(z-cz)**2>range*range||this.blocked?.(cx,cz,2))continue;
      if(!this.posts)this.boards();
      const m=this.matrix.makeRotationY(yaw).setPosition(cx,0,cz);
      this.posts!.setMatrixAt(boards,m);
      this.signs?.setMatrixAt(boards,m);
      const rows=Math.ceil(DIRECTIONS.length/COLS);
      this.signs?.geometry.getAttribute('boardTile').setXY(boards,i%COLS/COLS,1-(1+Math.floor(i/COLS))/rows);
      boards++;
    }
    if(this.signs)this.signs.geometry.getAttribute('boardTile').needsUpdate=true;
    for(const mesh of [this.concrete,this.posts,this.signs])if(mesh){
      mesh.count=mesh===this.concrete?panels:boards;
      mesh.visible=mesh.count>0;
      if(mesh.count){
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
        mesh.instanceMatrix.needsUpdate=true;
        mesh.boundingSphere=null;
      }
    }
  }

  dispose(){
    if(this.dead)return;
    this.dead=true;
    for(const mesh of [this.concrete,this.posts,this.signs])if(mesh){
      mesh.geometry.dispose();mesh.dispose();
      if(mesh!==this.concrete)(mesh.material as T.Material).dispose();
    }
    this.atlas?.dispose();this.group.clear();this.group.removeFromParent();
  }
}
