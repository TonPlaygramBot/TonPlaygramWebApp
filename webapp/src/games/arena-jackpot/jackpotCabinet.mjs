import * as T from 'three';

const AX=0,AY=-1.18,AZ=1.055;
export const CABINET_SPIN_ANCHOR = Object.freeze([AX,AY,AZ+.17]);
const ellipse=(g,x,y,rx,ry)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();};

function textureSurface(width,height,own){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const context=canvas.getContext('2d');
 const texture=own(new T.CanvasTexture(canvas));texture.colorSpace=T.SRGBColorSpace;
 return{context,texture,width,height};
}

function faceRect(w,h,r){
 const a=w*.5,b=h*.5,s=new T.Shape();
 s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);
 s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);
 s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);
 s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
 return s;
}

export function buildJackpotCabinet(scene,own){
 const m=(color,roughness=.6,metalness=0,emissive=0,emissiveIntensity=0)=>
   own(new T.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity}));
 const shell=m(0x172630,.44,.49), trim=m(0xb6935b,.37,.67), graphite=m(0x0d161d,.57,.29);
 const deck=m(0x304a51,.34,.4), seal=m(0x273033,.84,.05), sidePanel=m(0x29353a,.5,.4);
 const teal=m(0x43bdb6,.36,.25,0x438b88,.62),floor=m(0x17242b,.64,.08);
 const wall=m(0x12303a,.8,.22),cream=m(0xffd990,.31,.35);
 const mesh=(geo,mat,x,y,z,group=scene)=>{const o=new T.Mesh(geo,mat);o.position.set(x,y,z);group.add(o);return o;};
 const box=(w,h,d,mat,x,y,z)=>mesh(own(new T.BoxGeometry(w,h,d)),mat,x,y,z);
 const bevel=(w,h,depth,r,mat,x,y,z)=>{
  const geo=own(new T.ExtrudeGeometry(faceRect(w,h,r),{depth,curveSegments:5,steps:1,bevelEnabled:true,bevelSegments:2,bevelSize:.023,bevelThickness:.021}));
  return mesh(geo,mat,x,y,z);
 };
 const plate=(w,h,texture,x,y,z)=>mesh(own(new T.PlaneGeometry(w,h)),own(new T.MeshBasicMaterial({map:texture,toneMapped:false})),x,y,z);
 // Ambient space uses real geometry and a low-contrast painted floor.
 const ground=mesh(own(new T.PlaneGeometry(18,20)),floor,0,-2.35,-4);
 ground.rotation.x=-Math.PI/2;
 box(21,11,.20,wall,0,2.25,-6);
 for(let i=-3;i<=3;i++){
  const x=i*2.65;
  box(2.35,7,.13,sidePanel,x,1.15,-5.80);
  box(.015,6,.015,seal,x-1.14,1.15,-5.71);
 }
 const floorShade=textureSurface(128,128,own);
 const s=floorShade.context.createRadialGradient(64,64,3,64,64,63);
 s.addColorStop(0,'#020811b0');s.addColorStop(.61,'#0208116a');s.addColorStop(1,'#02081100');
 floorShade.context.fillStyle=s;floorShade.context.fillRect(0,0,128,128);
 const soft=mesh(own(new T.PlaneGeometry(6.1,4.8)),own(new T.MeshBasicMaterial({map:floorShade.texture,transparent:true,depthWrite:false})),0,-2.341,-.1);
 soft.rotation.x=-Math.PI/2;
 // Rear shell, plinth, reel opening and four real structural dividers.
 bevel(3.63,3.91,.78,.17,shell,0,-.14,-.77);
 bevel(3.54,.45,.36,.16,graphite,0,-2.09,-.49);
 bevel(3.41,.56,.95,.15,shell,0,-1.84,-.49);
 bevel(3.47,.065,1.01,.03,trim,0,-1.64,-.51);
 bevel(3.37,.52,.17,.09,deck,0,-1.22,.62);
 bevel(3.39,.065,.15,.03,trim,0,-.94,.66);
 bevel(3.54,.50,.59,.095,deck,0,1.53,.14);
 for(const side of [-1,1]){
  bevel(.19,3.50,.32,.064,sidePanel,side*1.71,-.26,.51);
  bevel(.064,2.93,.041,.02,trim,side*1.692,-.04,.86);
  bevel(.034,2.69,.020,.015,teal,side*1.60,-.03,.88);
 }
 bevel(3.23,.49,.42,.07,graphite,0,.83,.42);
 bevel(3.23,.25,.39,.06,graphite,0,-.67,.45);
 bevel(3.10,.035,.09,.012,trim,0,.57,.86);
 bevel(3.10,.034,.09,.012,trim,0,-.54,.86);
 for(const x of [-1.54,-.52,.52,1.54])bevel(.075,1.12,.16,.024,graphite,x,.015,.76);
 for(const x of [-1.54,1.54])for(const y of [-.507,.526]){
  mesh(own(new T.SphereGeometry(.024,12,7)),trim,x,y,.947);
 }
 // 3D sign and score surfaces physically attached to the cabinet.
 const top=textureSurface(768,196,own),hud=textureSurface(768,150,own),button=textureSurface(384,192,own);
 const border=(ctx,w,h,color)=>{
  ctx.fillStyle='#0c2029';ctx.fillRect(0,0,w,h);ctx.strokeStyle=color;ctx.lineWidth=4;ctx.strokeRect(10,10,w-20,h-20);
 };
 {
  const {context:c,width:w,height:h}=top;
  const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#183940');g.addColorStop(.55,'#0d222b');g.addColorStop(1,'#123742');
  c.fillStyle=g;c.fillRect(0,0,w,h);c.strokeStyle='#957c52';c.lineWidth=3;c.strokeRect(12,12,w-24,h-24);
  c.fillStyle='#8ee3da';c.textAlign='center';c.font='800 22px system-ui,sans-serif';c.fillText('TONPLAYGRAM  ARENA',w/2,57);
  c.fillStyle='#f8e6be';c.font='900 65px system-ui,sans-serif';c.fillText('ARENA JACKPOT',w/2,136);
 }
 plate(3.36,.47,top.texture,0,1.53,.90);
 plate(2.94,.265,hud.texture,0,.805,.892);
 const {context:cb,width:bw,height:bh}=button;
 {
  const grad=cb.createLinearGradient(0,0,0,bh);
  grad.addColorStop(0,'#f5db95');grad.addColorStop(1,'#c9985c');
  cb.fillStyle=grad;
  ellipse(cb,bw/2,bh/2,bw*.488,bh*.47);
  cb.strokeStyle='#3b3830';cb.lineWidth=4;cb.beginPath();cb.ellipse(bw/2,bh/2,bw*.437,bh*.392,0,0,Math.PI*2);cb.stroke();
  cb.fillStyle='#282a27';cb.font='900 50px system-ui,sans-serif';cb.textAlign='center';cb.fillText('RROTULLO',bw/2,115);
 }
 const base=bevel(1.63,.45,.13,.075,graphite,AX,AY,AZ-.14);
 const control=new T.Group();scene.add(control);control.position.set(AX,AY,AZ);
 const cap=mesh(own(new T.CylinderGeometry(.329,.346,.12,48).rotateX(Math.PI/2)),cream,0,0,0,control);
 cap.scale.x=2.0;cap.scale.y=.61;
 const ring=mesh(own(new T.TorusGeometry(.348,.031,8,44)),trim,0,0,.064,control);ring.scale.set(2,.62,1);
 const mask=mesh(own(new T.PlaneGeometry(1.36,.424)),own(new T.MeshBasicMaterial({map:button.texture,transparent:true,toneMapped:false})),0,0,.075,control);
 for(const x of [-1.25,1.25]){
  bevel(.37,.18,.07,.07,graphite,x,-1.23,.88);
  bevel(.30,.043,.03,.022,teal,x,-1.21,.966);
 }
 let busy=false,cached='';
 function setDisplay({points=0,status='GATI'}={}){
  const safe=String(points).slice(0,9),word=String(status).slice(0,19),key=safe+':'+word;
  if(key===cached)return;cached=key;
  const {context:c,width:w,height:h}=hud;
  border(c,w,h,'#536e67');
  c.fillStyle='#82d7ce';c.font='700 24px system-ui,sans-serif';c.fillText('PIKË LOJE',36,57);
  c.fillStyle='#fbebb8';c.font='800 44px system-ui,sans-serif';c.fillText(safe,36,111);
  c.fillStyle='#b6f0e7';c.font='700 31px system-ui,sans-serif';c.textAlign='right';c.fillText(word,w-36,95);c.textAlign='start';
  hud.texture.needsUpdate=true;
 }
 const press=(p,isBusy=busy)=>{
   busy=isBusy;control.position.z=AZ-.066*Math.max(0,Math.min(1,p));
   mask.material.opacity=busy?.76:1;
 };
 setDisplay();
 return{setDisplay,press};
}
