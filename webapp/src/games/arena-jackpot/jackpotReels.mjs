import * as T from 'three';
import {TAU,REEL_END_MS,reelAngle,reelTravel} from './jackpotReelMotion.mjs';
import {premiumReelEmblems} from './jackpotPremiumIcons.mjs';
import {CABINET_SPIN_ANCHOR,buildJackpotCabinet} from './jackpotCabinet.mjs';

const R=.81,W=.87,GAP=1.04;
const symbolsOf=source=>Array.isArray(source)?source.map(s=>typeof s==='string'?{id:s,label:s}:s):Object.entries(source).map(([id,item])=>typeof item==='string'?{id,label:item}:{id,...item});
const labelOf=s=>(s.faceLabel??s.label??s.name??s.id)+'';
const glyphType=s=>(''+s.id).toLowerCase();
function tileTexture(s){
 const c=document.createElement('canvas');c.width=256;c.height=256;
 const g=c.getContext('2d'),key=glyphType(s);
 const special=key==='bonus';
 const palette=['#adede5','#dcb775','#a8d6ff','#ffb390','#e1c7ff','#dbe4a0'];
 const tone=special?'#ffd785':palette[[...key].reduce((a,b)=>a+b.charCodeAt(0),0)%palette.length];
 const bg=g.createLinearGradient(0,0,256,256);bg.addColorStop(0,special?'#593e22':'#203b42');bg.addColorStop(.48,special?'#3d2c1c':'#16323b');bg.addColorStop(1,'#0b1e2a');
 g.fillStyle=bg;g.fillRect(0,0,256,256);
 for(let y=5;y<251;y+=3){g.fillStyle=y%8<3?'#c0ede008':'#07171f21';g.fillRect(8,y,240,1);}
 const plate=g.createLinearGradient(12,12,243,243);
 plate.addColorStop(0,'#fff0c3');plate.addColorStop(.32,tone);plate.addColorStop(.84,'#554d40');plate.addColorStop(1,tone);
 g.strokeStyle=plate;g.lineWidth=3;g.strokeRect(13,13,230,230);
 g.strokeStyle='#9dada04f';g.lineWidth=1;g.strokeRect(17,17,222,222);
 for(const [x,y] of [[22,22],[234,22],[22,234],[234,234]]){
   g.beginPath();g.arc(x,y,3.1,0,TAU);g.fillStyle='#b59b6a';g.fill();g.strokeStyle='#5a5747';g.stroke();
 }
 g.font='700 24px system-ui, sans-serif';g.textAlign='center';g.fillStyle=special?'#fff1c2':'#e6f5f4';g.fillText(labelOf(s).toUpperCase().slice(0,16),128,230,218);
 const result=new T.CanvasTexture(c);result.colorSpace=T.SRGBColorSpace;return result;
}
export function createJackpotReels(host,source,{reduced=false,onLost=()=>{},onAnchor=()=>{}}={}){
 const specs=symbolsOf(source);if(specs.length<2)throw new Error('Missing reel symbols');
 const stride=TAU/specs.length,faceH=Math.min(.73,R*1.76*Math.tan(stride/2));
 const scene=new T.Scene();scene.background=new T.Color('#0c1c26');scene.fog=new T.Fog('#10262e',13,32);
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
 const camera=new T.PerspectiveCamera(34,1,.12,58);
 scene.add(new T.HemisphereLight(0xe8fff8,0x32435b,1.74));
 const key=new T.DirectionalLight(0xffead0,2.8);key.position.set(-2,4,5);scene.add(key);
 const side=new T.DirectionalLight(0x87bcde,1.3);side.position.set(4,-.6,2);scene.add(side);
 const resources=new Set(),own=o=>(resources.add(o),o);
 const cabinet=buildJackpotCabinet(scene,own);
 const body=own(new T.LatheGeometry([[0,-W*.5],[R-.065,-W*.5],[R-.026,-W*.485],[R,-W*.427],[R,W*.427],[R-.026,W*.485],[R-.065,W*.5],[0,W*.5]].map(p=>new T.Vector2(...p)),48).rotateZ(Math.PI/2));
 const tile=own(new T.PlaneGeometry(W-.03,faceH));
 const rim=own(new T.TorusGeometry(R-.012,.027,7,48).rotateY(Math.PI/2));
 const brass=own(new T.MeshStandardMaterial({color:'#bd9252',metalness:.65,roughness:.33}));
 const drum=own(new T.MeshStandardMaterial({color:'#173039',metalness:.38,roughness:.47}));
 const texMeshes=specs.map(s=>own(new T.MeshBasicMaterial({map:own(tileTexture(s)),toneMapped:false})));
 const emblems=premiumReelEmblems(own);
 const groups=[];
 for(let i=0;i<3;i++){
   const reel=new T.Group();groups.push(reel);scene.add(reel);reel.position.x=(i-1)*GAP;
   reel.add(new T.Mesh(body,drum));
   for(const side of [-1,1]){const ring=new T.Mesh(rim,brass);ring.position.x=side*(W*.5+.009);reel.add(ring);}
   for(let j=0;j<specs.length;j++){
    const a=j*stride;const mesh=new T.Mesh(tile,texMeshes[j]);
    mesh.position.set(0,-Math.sin(a)*(R+.012),Math.cos(a)*(R+.012));mesh.rotation.x=a;reel.add(mesh);
    const make=emblems[specs[j].id];
    if(make){const relief=make();relief.position.set(0,.035,.016);mesh.add(relief);}
   }
 }
 let frame=0,running=null,disposed=false,lost=false;
 const index=id=>Math.max(0,specs.findIndex(s=>s.id===id));
 const show=ids=>{groups.forEach((g,i)=>g.rotation.x=-index(ids?.[i]??specs[i%specs.length]?.id)*stride);paint();};
 function paint(){if(!lost&&!disposed)renderer.render(scene,camera);}
 function resize(){
   const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
   renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,1.55));renderer.setSize(w,h,false);
   const tangent=Math.tan(camera.fov*Math.PI/360);
   camera.aspect=w/h;camera.position.set(.095,.71,Math.max(2.06/(tangent*camera.aspect),2.39/tangent)+.94);
   camera.lookAt(0,-.065,0);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
   const a=new T.Vector3(...CABINET_SPIN_ANCHOR).project(camera);
   const left=new T.Vector3(CABINET_SPIN_ANCHOR[0]-.71,CABINET_SPIN_ANCHOR[1],CABINET_SPIN_ANCHOR[2]).project(camera);
   const right=new T.Vector3(CABINET_SPIN_ANCHOR[0]+.71,CABINET_SPIN_ANCHOR[1],CABINET_SPIN_ANCHOR[2]).project(camera);
   onAnchor({left:(a.x+1)*50,top:(1-a.y)*50,width:(right.x-left.x)*50});
   paint();
 }
 const observer=new ResizeObserver(resize);
 function draw(now){
  frame=0;if(!running||disposed||lost)return;
  if(running.start===null)running.start=now;
  const a=running,elapsed=now-a.start;
  groups.forEach((g,i)=>{g.rotation.x=reelAngle(a.from[i],a.delta[i],i,elapsed);});
  cabinet.press(reduced?0:Math.max(0,1-elapsed/230),true);
  paint();
  if(elapsed<REEL_END_MS)frame=requestAnimationFrame(draw);
  else{running=null;cabinet.press(0,false);show(a.ids);a.resolve(true);}
 }
 function spin(ids){
   if(running||disposed||lost)return Promise.resolve(false);
   if(reduced){cabinet.press(0,false);show(ids);return Promise.resolve(true);}
   const from=groups.map(x=>x.rotation.x);
   const delta=from.map((value,i)=>reelTravel(value,-index(ids[i])*stride,i));
   return new Promise(resolve=>{running={ids,from,delta,resolve,start:null};frame=requestAnimationFrame(draw);});
 }
 function contextLost(e){e.preventDefault();lost=true;cancelAnimationFrame(frame);running?.resolve(false);running=null;onLost();}
 renderer.domElement.setAttribute('aria-hidden','true');renderer.domElement.addEventListener('webglcontextlost',contextLost);
 host.append(renderer.domElement);observer.observe(host);resize();show([]);
 return{show,spin,setDisplay(value){if(!disposed&&!lost){cabinet.setDisplay(value);if(!running)paint();}},press(value){if(!disposed&&!lost&&!running){cabinet.press(value,false);paint();}},dispose(){if(disposed)return;disposed=true;observer.disconnect();cancelAnimationFrame(frame);running?.resolve(false);running=null;renderer.domElement.removeEventListener('webglcontextlost',contextLost);for(const resource of resources)resource.dispose();renderer.dispose();renderer.domElement.remove();}};
}
