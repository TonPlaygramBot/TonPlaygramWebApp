import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { facadeEdges, type FacadeEdge } from './sourceCore.mjs';

export const podiumId = '1181044050';

// The boulevard-facing podium is a third footprint between the two towers.
// Its outer wall runs from north to south. Local +X points to the north tower.
export function podiumFace(building?: {id:string; p:number[][]; h:number}) {
  if (building?.id !== podiumId || Math.abs(building.h - 16) > .1) return;
  return facadeEdges(building.p).find(e => e.nx > .95 && e.nz < -.16 &&
    Math.abs(e.length - 49.42) < .18 && Math.hypot(e.x - 84.82,e.z - 562.73) < .15);
}

const pitch = 5.2, height = 16;
const rows = [[3.54,5.48],[8.42,10.34],[14.08,15.99]] as const;
const podiumLabels=['Fibank','','','Fibank','T W I N   T O W E R S','BKT','','VINOPOLY',''] as const;
const fasciaBase=2.63,fasciaHeight=.91,fibankY=3.07,fibankSize=.46,fibankInk='#253f72';
/** Exact UV bounds of the two Fibank bays authored in this atlas.
 * Plane UV rises from the ground, matching CanvasTexture.flipY. */
export function fibankUvRectangles(width:number){
  return podiumLabels.flatMap((name,i)=>name==='Fibank'
    ? [[.5+((i-4)*pitch-pitch/2)/width,fasciaBase/height,pitch/width,fasciaHeight/height] as const] : []);
}
export function fibankSignLight(night:number){
  // Match the bounded shared landmark lettering envelope, with no new day emission.
  return .94*Math.min(1,Math.max(0,Number.isFinite(night)?night:0));
}
function drawPodiumLetter(c:CanvasRenderingContext2D,x:number,y:number,size:number,label:string,ink:string,bold=600){
  c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
  c.font=bold+' 32px Arial, sans-serif';c.save();
  c.translate(x,y);c.scale(size/32,size/32);c.fillText(label,0,0);c.restore();
}
/** Only the existing glyphs, not the fascia or windows: one small reused
 * transparent mask for both bays (64 KiB base level, no photographic assets). */
function fibankGlyphMask(){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
  const c=canvas.getContext('2d');if(!c)return;
  c.scale(canvas.width/pitch,canvas.height/fasciaHeight);
  drawPodiumLetter(c,pitch/2,fasciaBase+fasciaHeight-fibankY,fibankSize,'Fibank','#ffffff',700);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.NoColorSpace;
  return texture;
}
function installFibankLighting(material:T.MeshStandardMaterial,mask:T.Texture,width:number,night:{value:number}){
  const ranges=fibankUvRectangles(width);
  material.customProgramCacheKey=()=>'tirana-podium-fibank-glyph-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.tiranaFibankMask={value:mask};
    shader.uniforms.tiranaFibankNight=night;
    shader.uniforms.tiranaFibankA={value:new T.Vector4(...ranges[0])};
    shader.uniforms.tiranaFibankB={value:new T.Vector4(...ranges[1])};
    // Same authored navy ink, amplified for the illuminated lettering.
    shader.uniforms.tiranaFibankColor={value:new T.Color(fibankInk).multiplyScalar(3)};
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform sampler2D tiranaFibankMask;
        uniform float tiranaFibankNight;
        uniform vec4 tiranaFibankA;
        uniform vec4 tiranaFibankB;
        uniform vec3 tiranaFibankColor;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(tiranaFibankNight>0.){
          vec2 a=(vMapUv-tiranaFibankA.xy)/tiranaFibankA.zw;
          vec2 b=(vMapUv-tiranaFibankB.xy)/tiranaFibankB.zw;
          // Derivatives before the branch: stable glyph filtering at oblique angles.
          vec2 gX=dFdx(a),gY=dFdy(a);
          float glyph=0.;
          if(all(greaterThanEqual(a,vec2(0.)))&&all(lessThanEqual(a,vec2(1.)))){
            glyph=textureGrad(tiranaFibankMask,a,gX,gY).a;
          }else if(all(greaterThanEqual(b,vec2(0.)))&&all(lessThanEqual(b,vec2(1.)))){
            glyph=textureGrad(tiranaFibankMask,b,gX,gY).a;
          }
          totalEmissiveRadiance+=tiranaFibankColor*(glyph*tiranaFibankNight);
        }`);
  };
}

// Original procedural glazing. All nine bays use one atlas and the existing
// business identity layer owns the OTP lettering. No photographic pixels.
function windowAtlas(width:number) {
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');
  canvas.width=2048;canvas.height=768;
  const c=canvas.getContext('2d');
  if (!c) return;
  c.scale(canvas.width/width,canvas.height/height);
  c.translate(width/2,0);
  const rect=(x:number,y:number,w:number,h:number,fill:string | CanvasGradient)=>{
    c.fillStyle=fill;c.fillRect(x-w/2,height-y-h,w,h);
  };
  const gradient=(lo:number,hi:number,colors:string[])=>{
    const g=c.createLinearGradient(0,height-lo,0,height-hi);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  };
  const letter=(x:number,y:number,size:number,label:string,ink:string,bold=600)=>{
    drawPodiumLetter(c,x,height-y,size,label,ink,bold);
  };
  rect(0,0,width,height,'#393631');
  rect(0,10,width,4.3,gradient(10,14.3,['#152938','#235177','#5386ad','#7199ae']));
  rect(0,5.25,width,3.4,gradient(5.25,8.65,['#697780','#a0aeb0','#748992']));
  // Subtle tree silhouettes, broken up at glazing joints.
  for(let tree=0;tree<8;tree++){
    const x=-22+tree*6.4;
    const y=2.4+.65*Math.sin(tree*37);
    c.strokeStyle='#102a3d82';
    for(let b=-2;b<=2;b++){
      c.lineWidth=.09-.023*Math.abs(b);
      c.beginPath();c.moveTo(x,5.8);c.quadraticCurveTo(x+.12,4.3,x+b*.96,y+.4);c.stroke();
    }
    for(let leaf=0;leaf<185;leaf++) {
      const dx=2.65*Math.sin(leaf*7+tree)*Math.sin(leaf*33);
      c.beginPath();c.ellipse(x+dx,y+.51*Math.cos(tree*5+leaf*3)+Math.abs(dx)*.19,
        .19+.12*Math.sin(leaf),.15,leaf*.41,0,2*Math.PI);
      c.fillStyle='#102d4238';c.fill();
    }
  }
  for(let i=-4;i<=4;i++) {
    const x=i*pitch;
    const lobby=i===0;
    rect(x,0,pitch,3.58,gradient(0,3.58,lobby?
      ['#141d22','#4a4032','#1e2727','#151313']:
      ['#243234','#617374','#243339','#171f26']));
    // Receding lobby floor, brass wall lights and lit shop displays.
    rect(x,0,5,.55,gradient(0,.55,['#423e36','#80705b','#383534']));
    for(let j=-2;j<=2;j++) {
      const u=x+j*.97;
      rect(u,2.32,.41,.035,'#fff3c7');
      rect(u,.58,.78,1.48,j%2?'#253333a0':'#384340a0');
      if(lobby) {
        rect(u,1.25,.045,.72,'#ffd98e');
        rect(u,.06,.035,.38,'#f0c28973');
      } else {
        rect(u,.85,.66,.07,'#cbc6a4');
        rect(u,1.17,.52,.31,(j+i)%3?'#b4a98e':'#708f9e');
      }
      rect(u+.22,.15,.21,2.4,'#adc5cb22');
      rect(u+.43,.15,.04,2.4,'#dbf4f64d');
    }
    if(lobby){
      // Floor tiles converge behind the doors. Keep trim and highlights
      // registered to the same glazing atlas as the canopy and lettering.
      for(let k=-7;k<=7;k++){
        c.beginPath();c.moveTo(k*.32,height);c.lineTo(k*.13,height-.55);
        c.lineWidth=.019;c.strokeStyle='#d5c0a376';c.stroke();
      }
      for(const y of [.185,.346,.449,.51])rect(0,y,4.97,.018,'#e7c9965a');
      for(const side of [-1,1]){
        for(let k=0;k<11;k++)rect(side*(1.149+k*.061),.61,.029,1.55,
           k%3?'#cead705b':'#5c382a99');
        rect(side*1.44,2.252,.61,.061,'#ffe9bd');
        rect(side*1.44,2.189,.7,.097,'#fed59051');
      }
    }
    for(let j=-2;j<=2;j++) {
      const u=x+j*pitch/5;
      rect(u,5.46,pitch/5,3.1,j%2?'#a7b6be22':'#c3d5d129');
      rect(u,10.23,pitch/5,4,j%2?'#102b4814':'#c4e1ff0c');
      rect(u-pitch/10,5.46,.032,8.74,'#1a2f3baf');
      rect(u-pitch/10+.04,5.46,.018,8.74,'#bad0dc96');
    }
    if(Math.abs(i)<=2) {
      letter(x,7.03,.56,'N O A','#45596a');
      letter(x,6.63,.19,'T R A D I N G','#495868');
    } else for(let j=0;j<12;j++) rect(x,5.6+j*.22,4.96,.032,'#cbd9db6f');
    const label=podiumLabels[i+4];
    const fascia=i===2?'#00794b':i===1?'#a6262e':(i===-3 || label==='Fibank')?'#d8d9d7':'#201f20';
    rect(x,fasciaBase,pitch,fasciaHeight,fascia);
    letter(x,fibankY,lobby?.32:fibankSize,label,lobby?'#e5c585':label==='Fibank'?fibankInk:'#eee9de',lobby?500:700);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

export class TwinTowersFront {
  readonly group=new T.Group();
  private atlas?:T.CanvasTexture;
  private fibankMask?:T.CanvasTexture;
  private readonly fibankNight={value:0};
  private retired=false;
  constructor(private edge:FacadeEdge) {
    const e=this.edge;
    this.group.position.set(e.x,0,e.z);
    this.group.rotation.y=e.yaw;
    this.group.name='Tirana:Kullat Binjake · entrance';
    this.group.userData.osmWay=podiumId;
    this.group.visible=false;
  }
  update(viewer:{x:number;z:number},battery:boolean,night=0){
    if(this.retired)return;
    this.fibankNight.value=fibankSignLight(night);
    const {x,z}=this.edge;
    this.group.visible=Math.hypot(viewer.x-x,viewer.z-z)<(battery?105:210);
    if(this.group.visible && !this.group.children.length) this.mount();
  }
  private mount(){
    const width=this.edge.length;
    const pieces:T.BufferGeometry[]=[];
    const put=(g:T.BufferGeometry,color:number,x:number,y:number,z:number)=>{
      const rgb=new T.Color(color);
      const count=g.getAttribute('position').count;
      const palette=new T.BufferAttribute(new Float32Array(count*3),3);
      for(let i=0;i<count;i++)palette.setXYZ(i,rgb.r,rgb.g,rgb.b);
      g.setAttribute('color',palette);pieces.push(g.translate(x,y,z));
    };
    const beam=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>
      put(new T.BoxGeometry(w,h,d),color,x,y,z);
    const round=(x:number,y:number,z:number,r:number,h:number,color:number)=>
      put(new T.CylinderGeometry(r,r,h,12),color,x,y,z);
    const steel=0xb6b9b0, bronze=0xc2a477, graphite=0x302f2e;
    this.atlas=windowAtlas(width);
    const panes=new T.Mesh(new T.PlaneGeometry(width,height),
      new T.MeshStandardMaterial({map:this.atlas??null, color:this.atlas?0xffffff:0x527184,roughness:.26,metalness:.08,
        emissiveMap:this.atlas??null,emissive:this.atlas?0x777777:0}));
    if(this.atlas){
      this.fibankMask=fibankGlyphMask();
      if(this.fibankMask)installFibankLighting(panes.material,this.fibankMask,width,this.fibankNight);
    }
    panes.name='Tirana:podium glazing';panes.position.set(0,height/2,.28);
    this.group.add(panes);
    for(const [base,top] of rows){
      const mid=(base+top)/2;
      beam(0,mid,.32,width,top-base,.18,0x706358);
      for(let i=0;i<32;i++) {
        const x=((i+.5)/32-.5)*width;
        beam(x,mid,.46,width/32-.025,top-base-.055,.12,[0xd1bea4,0xd8c9b0,0xcebba5][i%3]);
      }
      beam(0,base,.49,width,.058,.13,0x6a625b);
    }
    for(let j=-4;j<=5;j++) {
      const x=(j-.5)*pitch;
      round(x,4.21,.53,.231,8.42,steel);
      round(x,.22,.53,.273,.44,graphite);
      for(let k=0;k<8;k++)round(x,3.7+k*.205,.53,.253,.061,0x6d6961);
      round(x,5.48,.53,.27,.09,bronze);
      round(x,8.33,.53,.28,.15,bronze);
    }
    for(let j=-4;j<=4;j++){
      const x=pitch*j;
      for(let k=-2;k<=2;k++)beam(x+k*.958,1.275,.3,.041,2.55,.04,0x484746);
      beam(x,2.59,.344,5.1,.085,.15,steel);
      for(const sign of [-1,1]){
        beam(x+sign*1.1,1.3,.39,.066,2.59,.09,j===0?bronze:steel);
        beam(x+sign*.114,1.14,.438,.044,.63,.08,bronze);
      }
      beam(x,1.28,.406,.046,2.55,.08,steel);
    }
    // The two existing sign LODs both sit on this fascia.
    beam(2*pitch,3.08,.405,4.6,.9,.25,0x1b6845);
    // Recessed portal, contrasting stone jambs, overhead grille and threshold.
    for(const sign of [-1,1]){
      beam(sign*2.02,1.31,.516,.47,2.62,.46,0x2c3030);
      beam(sign*1.785,1.31,.712,.062,2.62,.06,bronze);
      beam(sign*2.02,1.56,.751,.069,.81,.043,0xffdf9e);
      // Sidelights, fluted metal reveals and two stone planters, all
      // inside the threshold bounds and clear of the double doors.
      for(let k=0;k<5;k++)beam(sign*(1.825+k*.037),1.285,.749,.017,2.48,.03,bronze);
      for(const y of [.439,2.067])beam(sign*1.41,y,.47,.594,.034,.053,bronze);
      const planterX=sign*1.49;
      put(new T.CylinderGeometry(.212,.146,.389,12),0xa69c89,planterX,.34,.97);
      round(planterX,.553,.97,.227,.043,0xd1bea4);
      round(planterX,.579,.97,.183,.019,graphite);
      for(let k=0;k<5;k++){
        const angle=k*2.4;
        const leaves=new T.SphereGeometry(.126,6,4).scale(.82,1.14+.39*(k%3),.77);
        leaves.rotateZ(Math.cos(angle)*.49);
        put(leaves,[0x37533a,0x5c773e,0x738b4b][k%3],planterX+Math.cos(angle)*.104,.704,.97+Math.sin(angle)*.095);
      }
    }
    beam(0,2.55,.789,4.57,.135,1.02,0x4f4036);
    for(let i=-13;i<=13;i++)beam(i*.159,2.466,.787,.056,.055,.94,bronze);
    beam(0,2.558,1.316,4.6,.081,.04,0xf6d29b);
    beam(0,.085,.922,4.46,.12,1.29,0x8d8173);
    beam(0,.15,.964,2.71,.017,.89,0x332d28);
    const geometry=mergeGeometries(pieces,false);
    pieces.forEach(g=>g.dispose());
    const structure=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.12}));
    structure.name='Tirana:podium columns and entry';
    structure.receiveShadow=true;structure.castShadow=true;
    this.group.add(structure);
  }
  dispose(){
    if(this.retired)return;
    this.retired=true;this.atlas?.dispose();this.fibankMask?.dispose();
    for(const mesh of this.group.children)if(mesh instanceof T.Mesh){
      mesh.geometry.dispose();mesh.material.dispose();
    }
    this.group.removeFromParent();this.group.clear();
  }
}
