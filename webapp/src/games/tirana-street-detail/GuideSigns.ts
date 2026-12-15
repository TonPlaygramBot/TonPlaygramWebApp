import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {GuideLine,GuideSignRow} from './guideSignsData.mjs';

type Site={x:number;z:number;row:GuideSignRow};
type Nearby=(viewer:{x:number;z:number},radius:number,limit:number)=>Site[];
const WIDTH=512,HEIGHT=224,CAPACITY=4;
const boardDepth=.056;

// Galvanised twin posts, collars, folded back, braces and edge returns. The
// supports never rotate to face the camera. Only the approach gets a legend.
function supportGeometry(){
  const parts:T.BufferGeometry[]=[];
  const part=(geometry:T.BufferGeometry,x:number,y:number,z:number,hex:number)=>{
    const color=new T.Color(hex),count=geometry.getAttribute('position').count;
    const tint=new T.BufferAttribute(new Float32Array(count*3),3);
    for(let i=0;i<count;i++)tint.setXYZ(i,color.r,color.g,color.b);
    geometry.setAttribute('color',tint);parts.push(geometry.translate(x,y,z));
  };
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>
    part(new T.BoxGeometry(w,h,d),x,y,z,color);
  // Use the destination plate itself as the front of the folded shell.
  // A second front just 5 mm behind it can share its depth value in long
  // approaches. Keep the metal sides and rear, tucked into the folded rim.
  const shell=new T.BoxGeometry(2.81,1.255,boardDepth);
  const normal=shell.getAttribute('normal');
  shell.setIndex(Array.from(shell.index!.array).filter(i=>normal.getZ(i)<.5));
  shell.clearGroups();
  part(shell,0,3,0,0x9aabae);
  for(const side of [-1,1]){
    const x=side*.86;
    part(new T.CylinderGeometry(.046,.058,3.45,10),x,1.735,-.14,0x8c9b9e);
    // Embed the foot to the same depth as a street-name socket.
    part(new T.CylinderGeometry(.082,.118,.46,10),x,.15,-.14,0x556169);
    part(new T.CylinderGeometry(.087,.091,.055,10),x,.375,-.14,0xa2afb1);
    part(new T.CylinderGeometry(.042,.054,.04,10),x,3.475,-.14,0x53646b);
    for(const y of [2.61,3.39])box(x,y,-.14,.112,.092,.123,0x536369);
    box(0,3+side*.611,.024,2.81,.033,.043,0xcad1d2);
    box(side*1.389,3,.021,.035,1.19,.044,0xcad1d2);
    box(0,3+side*.39,-.057,2.59,.077,.067,0x69777d);
  }
  const result=mergeGeometries(parts,false);
  for(const part of parts)part.dispose();
  return result;
}

function inscription(c:CanvasRenderingContext2D,[text,turn,category]:GuideLine){
  const local=category==='place';
  const foreground=local?'#10202a':'#fffefa';
  const base=local?'#eff2e9':category==='road'?'#094b99':'#804125';
  c.fillStyle=base;c.fillRect(0,0,WIDTH,HEIGHT/2);
  c.strokeStyle=foreground;c.lineWidth=3;c.strokeRect(8,7,496,98);
  const sheen=c.createLinearGradient(0,0,0,112);
  sheen.addColorStop(0,'#ffffff17');sheen.addColorStop(.46,'#ffffff00');sheen.addColorStop(1,'#00102317');
  c.fillStyle=sheen;c.fillRect(0,0,512,112);
  c.fillStyle=foreground;
  c.save();
  c.translate(turn===1?460:52,56);
  c.rotate(turn*Math.PI/2);
  c.beginPath();c.moveTo(0,-31);c.lineTo(28,-2);c.lineTo(18,7);c.lineTo(7,-5);
  c.lineTo(7,29);c.lineTo(-7,29);c.lineTo(-7,-5);c.lineTo(-18,7);c.lineTo(-28,-2);c.closePath();c.fill();
  c.restore();
  c.textBaseline='middle';c.textAlign='center';
  c.font='bold 52px Arial, sans-serif';
  c.fillText(text,turn===1?223:289,59,384);
  for(const x of [16,496])for(const y of [16,96]){
    c.fillStyle='#33424b';c.beginPath();c.arc(x,y+1,3.2,0,Math.PI*2);c.fill();
    c.fillStyle='#cad4cf';c.beginPath();c.arc(x,y,2.5,0,Math.PI*2);c.fill();
  }
}

export class GuideSigns {
  readonly group=new T.Group();
  private readonly supports:T.InstancedMesh;
  private readonly faces:T.InstancedMesh;
  private readonly atlas:T.CanvasTexture;
  private readonly context:CanvasRenderingContext2D;
  private readonly matrix=new T.Matrix4();
  private readonly slots=new Array<string>(CAPACITY).fill('');
  private previous:Site[]=[];
  private disposed=false;

  constructor(private readonly near:Nearby){
    const canvas=document.createElement('canvas');
    canvas.width=2*WIDTH;canvas.height=2*HEIGHT;
    const c=canvas.getContext('2d');
    if(!c)throw Error('Route sign canvas unavailable');
    this.context=c;
    this.atlas=new T.CanvasTexture(canvas);
    this.atlas.colorSpace=T.SRGBColorSpace;this.atlas.anisotropy=4;
    const frame=new T.MeshStandardMaterial({roughness:.61,metalness:.25,vertexColors:true});
    const face=new T.MeshStandardMaterial({map:this.atlas,emissiveMap:this.atlas,emissive:0xffffff,
      emissiveIntensity:.18,roughness:.47,metalness:.04});
    face.userData.environmentLight='street';face.userData.nightIntensity=.48;
    face.customProgramCacheKey=()=> 'tirana-guide-reflective-v1';
    face.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 guideTile;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        vMapUv=guideTile+(vec2(1.)+uv*vec2(510.,222.))/vec2(1024.,448.);
        vEmissiveMapUv=vMapUv;`);
    };
    const panel=new T.PlaneGeometry(2.75,1.195).translate(0,3,boardDepth/2);
    panel.setAttribute('guideTile',new T.InstancedBufferAttribute(new Float32Array(CAPACITY*2),2).setUsage(T.DynamicDrawUsage));
    this.supports=new T.InstancedMesh(supportGeometry(),frame,CAPACITY);
    this.faces=new T.InstancedMesh(panel,face,CAPACITY);
    this.group.name='Tirana:directional-guides';
    this.supports.name='Route guides:galvanised frames';
    this.faces.name='Route guides:destination plates';
    for(const mesh of [this.supports,this.faces]){
      mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.group.add(mesh);
    }
    this.group.visible=false;
  }

  update(viewer:{x:number;z:number},battery:boolean){
    if(this.disposed)return;
    const sites=this.near(viewer,battery?95:165,battery?2:CAPACITY);
    if(sites.length===this.previous.length&&sites.every(s=>this.previous.includes(s)))return;
    this.previous=sites;
    this.group.visible=!!sites.length;
    this.supports.count=this.faces.count=sites.length;
    if(!sites.length)return;
    const uv=this.faces.geometry.getAttribute('guideTile') as T.InstancedBufferAttribute;
    let redraw=false;
    for(let i=0;i<sites.length;i++){
      const {x,z,row}=sites[i];
      let slot=this.slots.indexOf(row[0]);
      if(slot<0){
        slot=this.slots.findIndex(id=>!sites.some(p=>p.row[0]===id));
        this.slots[slot]=row[0];
        const c=this.context;
        c.save();c.translate(slot%2*WIDTH,Math.floor(slot/2)*HEIGHT);
        inscription(c,row[4]);c.translate(0,HEIGHT/2);inscription(c,row[5]);c.restore();
        redraw=true;
      }
      this.matrix.makeRotationY(row[3]).setPosition(x,0,z);
      this.supports.setMatrixAt(i,this.matrix);
      this.faces.setMatrixAt(i,this.matrix);
      uv.setXY(i,(slot%2)*.5,slot<2?.5:0);
    }
    if(redraw)this.atlas.needsUpdate=true;
    uv.needsUpdate=this.supports.instanceMatrix.needsUpdate=this.faces.instanceMatrix.needsUpdate=true;
  }

  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.previous=[];
    this.group.removeFromParent();this.group.visible=false;
    for(const mesh of [this.supports,this.faces]){
      mesh.dispose();mesh.geometry.dispose();(mesh.material as T.Material).dispose();
    }
    this.atlas.dispose();
  }
}
