import * as T from 'three';
import type {JunctionNameRow} from './junctionNameData.mjs';

type Site={x:number;z:number;row:JunctionNameRow};
type Nearby=(viewer:{x:number;z:number},radius:number,limit:number)=>Site[];
const limit=8, width=384, height=96;
const plateHalf=1.04, plateY=.25;

// Flanged socket, rolled steel tube, two compression collars and a domed cap.
// All decorative hardware shares this one indexed geometry.
function poleGeometry(){
  const profile=[
    [.104,.01],[.104,.28],[.102,.31],[.075,.345],[.075,.38],[.057,.4],[.052,.425],
    [.052,2.23],[.069,2.245],[.069,2.28],[.054,2.3],[.052,2.86],[.067,2.87],[.067,2.91],
    [.052,2.92],[.052,3.46],[.068,3.475],[.067,3.494],[.044,3.515],[0,3.526]
  ];
  const geometry=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),10);
  const position=geometry.getAttribute('position');
  const colors=new T.BufferAttribute(new Float32Array(position.count*3),3);
  for(let i=0;i<position.count;i++){
    const y=position.getY(i);
    const shade=y<.39?.125:y>2.22?.31:.51;
    colors.setXYZ(i,shade*.89,shade,shade*1.06);
  }
  geometry.setAttribute('color',colors);
  return geometry;
}

function bladeGeometry(){
  const outline=new T.Shape();
  const x=plateHalf,y=plateY,r=.055;
  outline.moveTo(-x+r,-y);
  outline.lineTo(x-r,-y);outline.quadraticCurveTo(x,-y,x,-y+r);
  outline.lineTo(x,y-r);outline.quadraticCurveTo(x,y,x-r,y);
  outline.lineTo(-x+r,y);outline.quadraticCurveTo(-x,y,-x,y-r);
  outline.lineTo(-x,-y+r);outline.quadraticCurveTo(-x,-y,-x+r,-y);
  const geo=new T.ExtrudeGeometry(outline,{depth:.124,curveSegments:3,bevelThickness:.006,bevelSize:.007,bevelSegments:1});
  geo.translate(0,0,-.062);
  const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv'),normal=geo.getAttribute('normal');
  for(let i=0;i<pos.count;i++){
    const nz=normal.getZ(i);
    // Mirror U only on the rear face. The metal edge samples a constant
    // aluminium swatch at the atlas margin rather than stretched text.
    if(Math.abs(nz)>.99)uv.setXY(i,.5+Math.sign(nz)*pos.getX(i)/(2*x),.5+pos.getY(i)/(2*y));
    else uv.setXY(i,.5,.005);
  }
  geo.clearGroups();
  geo.setAttribute('tile',new T.InstancedBufferAttribute(new Float32Array(limit*2*2),2).setUsage(T.DynamicDrawUsage));
  return geo;
}

// Original clock-tower pictogram. Preserve the actual name and Albanian
// diacritics, including long names, instead of cutting to a fixed character count.
function drawName(c:CanvasRenderingContext2D,text:string,index:number){
  const split=text.indexOf(' ');
  c.save();
  c.translate((index%2)*width,Math.floor(index/2)*height);
  c.fillStyle='#b4bec1';c.fillRect(0,0,width,height);
  const enamel=c.createLinearGradient(0,0,0,height);
  enamel.addColorStop(0,'#16619a');enamel.addColorStop(.55,'#124781');enamel.addColorStop(1,'#0c3761');
  c.fillStyle=enamel;c.fillRect(4,4,376,88);
  c.strokeStyle='#ebf6f9';c.lineWidth=2;c.strokeRect(9,9,366,78);
  c.fillStyle='#aa203a';c.fillRect(16,15,47,66);
  c.fillStyle='#fff9e9';
  c.beginPath();c.moveTo(29,38);c.lineTo(39.5,20);c.lineTo(50,38);c.closePath();c.fill();
  c.fillRect(32,40,15,19);c.fillRect(29,60,21,2);
  c.fillStyle='#96243b';c.beginPath();c.arc(39.5,46,4,0,2*Math.PI);c.fill();
  c.fillStyle='#fff9e9';c.textAlign='center';c.textBaseline='middle';c.font='bold 10px Arial';
  c.fillText('TIRANË',39.5,71);
  c.fillStyle='#fcfefb';c.font='bold 18px Arial';
  c.fillText(text.slice(0,split).toUpperCase(),216,29);
  c.font='bold 39px Arial';c.fillText(text.slice(split+1),216,59,277);
  for(const px of [73,361])for(const py of [20,76]){
    c.fillStyle='#102d42';c.beginPath();c.arc(px,py+1,3.3,0,2*Math.PI);c.fill();
    c.fillStyle='#d8e1e4';c.beginPath();c.arc(px,py,2.5,0,2*Math.PI);c.fill();
  }
  c.restore();
}

export class JunctionNames {
  readonly group=new T.Group();
  private readonly tube:T.InstancedMesh;
  private readonly blades:T.InstancedMesh;
  private readonly atlas:T.CanvasTexture;
  private readonly ctx:CanvasRenderingContext2D;
  private readonly matrix=new T.Matrix4();
  private readonly slots=new Array<string>(limit*2).fill('');
  private last:Site[]=[];
  private disposed=false;

  constructor(private readonly near:Nearby){
    const canvas=document.createElement('canvas');
    canvas.width=width*2;canvas.height=height*limit;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Road name canvas unavailable');
    this.ctx=ctx;
    this.atlas=new T.CanvasTexture(canvas);
    this.atlas.colorSpace=T.SRGBColorSpace;this.atlas.anisotropy=4;
    const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.51,metalness:.3});
    const enamel=new T.MeshStandardMaterial({map:this.atlas,roughness:.52,metalness:.04,
      emissiveMap:this.atlas,emissive:0xffffff,emissiveIntensity:.15});
    enamel.userData.environmentLight='street';enamel.userData.nightIntensity=.46;
    enamel.customProgramCacheKey=()=> 'tirana-junction-enamel-v1';
    enamel.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 tile;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        vMapUv=tile+((vec2(1.)+uv*vec2(382.,94.))/768.);
        vEmissiveMapUv=vMapUv;`);
    };
    this.tube=new T.InstancedMesh(poleGeometry(),metal,limit);
    this.blades=new T.InstancedMesh(bladeGeometry(),enamel,limit*2);
    this.group.name='Tirana:paired-junction-names';
    this.tube.name='Street names:steel posts';this.blades.name='Street names:enamel plates';
    for(const mesh of [this.tube,this.blades]){
      mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.group.add(mesh);
    }
    this.group.visible=false;
  }

  update(viewer:{x:number;z:number},battery:boolean){
    if(this.disposed)return;
    const sites=this.near(viewer,battery?54:90,battery?4:limit);
    if(sites.length===this.last.length&&sites.every(s=>this.last.includes(s)))return;
    this.last=sites;
    this.group.visible=!!sites.length;
    this.tube.count=this.blades.count=0;
    if(!sites.length)return;
    // Preserve texture slots on distance-order changes and reuse names
    // common to adjacent intersections. Upload only for a new inscription.
    const active=new Set(sites.flatMap(s=>[s.row[3],s.row[4]]));
    const uv=this.blades.geometry.getAttribute('tile') as T.InstancedBufferAttribute;
    for(const {x,z,row} of sites){
      this.tube.setMatrixAt(this.tube.count++,this.matrix.makeTranslation(x,0,z));
      for(const i of [0,1] as const){
        const text=i===0?row[3]:row[4];
        let slot=this.slots.indexOf(text);
        if(slot<0){
          slot=this.slots.findIndex(s=>!active.has(s));
          this.slots[slot]=text;
          drawName(this.ctx,text,slot);
          this.atlas.needsUpdate=true;
        }
        const n=this.blades.count++;
        this.matrix.makeRotationY(i===0?row[5]:row[6]).setPosition(x,2.585+i*.61,z);
        this.blades.setMatrixAt(n,this.matrix);
        uv.setXY(n,(slot%2)/2,1-(Math.floor(slot/2)+1)/limit);
      }
    }
    uv.needsUpdate=this.tube.instanceMatrix.needsUpdate=this.blades.instanceMatrix.needsUpdate=true;
  }

  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.last=[];
    this.group.removeFromParent();
    for(const mesh of [this.tube,this.blades]){
      mesh.dispose();mesh.geometry.dispose();(mesh.material as T.Material).dispose();
    }
    this.atlas.dispose();
  }
}
