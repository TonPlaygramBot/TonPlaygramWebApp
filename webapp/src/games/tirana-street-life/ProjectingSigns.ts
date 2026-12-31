import {uploadRetailBatch} from './retailBatches';
import * as T from 'three';
import {emblems,words} from './shopGlassArt';
import type {WindowPlan} from './shopWindows.mjs';

type Site={shop?:string|null;width:number;buildingId?:string;shallowMount?:boolean;facadeEntrance?:boolean;visualStyle?:string;placementMatch?:string};
type Mount={slot:number;x:number;shaded:boolean};
const colours=['#582e23','#284439','#7c4227','#395632','#233c4d','#215948','#5c3044','#6f2d38',
 '#362d46','#53362c','#1e4654','#2d3a5c','#3e5132','#743f59','#6a3526','#362e25',
 '#16535a','#553c2b','#2d4a60','#196068','#743034','#3c2b42','#804727','#1d433c'];
const labels=[...words,'BIÇIKLETA','VEGLA','ELEKTROSHTËPIAKE','LAVANDERI','BOJËRA','NDRIÇIM','SHTËPI','SPORT'];
// Painted in the same coordinates as the existing etched trade symbols.
const icons=[...emblems,
 'M-25 27a15 15 0 1 1 .1 0M25 27a15 15 0 1 1 .1 0M-25 12L-9 -11L2 12H-25M-9 -11H16L2 12M25 12L13 -21H24M-10 -11L-14 -20H-20M-14 -20H-6',
 'M-27 22L1 -6Q-4 -28 17 -26L8 -16L17 -7L29 -18Q32 4 10 3L-18 31Z M-19 20L-18 19',
 'M-20 -31H20V31H-20Z M-20 -5H20M-11 -20V-13M-11 3V14',
 'M-25 -31H25V31H-25Z M-25 -15H25M-15 -23H-8M16 -23H17 M0 -8A16 16 0 1 1 -.1 -8M-14 7Q-8 0 1 7T14 7',
 'M-25 -29H23V-11H-25Z M23 -20H33V-1L0 5V12 M-4 12H4V30H-4Z',
 'M-8 12C-8 0 -21 0 -21 -14A21 19 0 0 1 21 -14C21 0 8 0 8 12Z M-8 20H8M-4 28H4',
 'M-32 -5H32Q30 17 17 24H-17Q-30 17 -32 -5Z M-40 -5H40M-26 -14Q0 -33 26 -14ZM0 -23V-30',
 'M-42 0H42M-31 -13V13H-20V-13ZM20 -13V13H31V-13Z M-34 -6H-40V6H-34M34 -6H40V6H34'];

export function projectingSign(site:Site,plan:WindowPlan|undefined,shaded:boolean):Mount|undefined{
 const slot=plan?.workshop===undefined?plan?.showcase:16+plan.workshop;
 // Only a lighting shop should receive a dedicated lighting sign.
 if(plan?.workshop===5 && site.shop==='electrical')return;
 if(slot===undefined||!site.buildingId||site.width<3.1||site.shallowMount||site.facadeEntrance||
    site.visualStyle||site.placementMatch==='estimated-adjacent-footprint'||slot===5||slot===6)return;
 // Opposite the door, fixed to the existing outer jamb. Keep pharmacy
 // crosses, barber poles, shallow sites and custom facades separate.
 return {slot,x:(plan!.panes.at(-1)!.x<0?1:-1)*(site.width/2-.067),shaded};
}

function enamel(){
 if(typeof document==='undefined'||typeof Path2D==='undefined')return;
 const atlas=document.createElement('canvas');
 atlas.width=768;atlas.height=1152;
 const ctx=atlas.getContext('2d');
 if(!ctx)return;
 const c=ctx;
 for(const [i,word] of labels.entries()){
  c.save();
  c.translate(i%4*192+96,Math.floor(i/4)*192+96);
  c.fillStyle=colours[i];c.fillRect(-96,-96,192,192);
  c.strokeStyle='#e7bd7e';c.lineWidth=2;
  for(const r of [79,84]){c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.stroke();}
  c.save();c.translate(0,-16);
  c.lineCap=c.lineJoin='round';c.lineWidth=4.4;
  c.strokeStyle='#fff3d2';c.stroke(new Path2D(icons[i]));c.restore();
  c.fillStyle='#fff1d1';c.textAlign='center';c.font='bold 23px Arial,sans-serif';
  c.fillText(word,0,42,125);
  c.restore();
 }
 const texture=new T.CanvasTexture(atlas);
 texture.name='Tirana · projecting shop emblems';
 texture.colorSpace=T.SRGBColorSpace;
 texture.anisotropy=4;
 return texture;
}

// Local X points along the storefront. Front and back have independent
// outward winding and UVs so both directions of approach read correctly.
function signGeometry(){
 const pos:number[]=[],uv:number[]=[],rgb:number[]=[],indices:number[]=[];
 const brass=new T.Color(0xb88649),iron=new T.Color(0x303135),paper=new T.Color(0xffffff);
 function vertex(x:number,y:number,z:number,t:T.Color,u=-1,v=-1){
  pos.push(x,y,z);rgb.push(t.r,t.g,t.b);uv.push(u,v);
 }
 function bar(y:number,z:number,w:number,h:number,d:number,t:T.Color){
  const box=new T.BoxGeometry(w,h,d).translate(0,y,z);
  const offset=pos.length/3,p=box.getAttribute('position');
  for(let i=0;i<p.count;i++)vertex(p.getX(i),p.getY(i),p.getZ(i),t);
  for(const i of box.index!.array)indices.push(i+offset);
  box.dispose();
 }
 // Bracket, backplate, finial and two links.
 bar(.196,-.39,.102,.265,.072,iron);
 bar(.306,-.034,.047,.04,.804,iron);
 bar(.306,.366,.06,.068,.056,brass);
 for(const z of [-.125,.125])bar(.259,z,.03,.10,.025,brass);
 const n=32;
 for(const side of [1,-1]){
  const start=pos.length/3;
  vertex(side*.042,0,0,paper,.5,.5);
  for(let j=0;j<n;j++){
   const a=2*Math.PI*j/n,y=Math.sin(a),z=-side*Math.cos(a);
   vertex(side*.042,.261*y,.261*z,paper,.5-side*z*.455,.5+y*.455);
   indices.push(start,start+j+1,start+(j+1)%n+1);
  }
 }
 const rings=[[-.042,.261],[-.047,.274],[-.032,.283],[.032,.283],[.047,.274],[.042,.261]];
 for(let k=1;k<rings.length;k++){
  const start=pos.length/3;
  for(let j=0;j<n;j++){
   const a=2*Math.PI*j/n;
   for(const [x,r] of [rings[k-1],rings[k]])vertex(x,r*Math.sin(a),r*Math.cos(a),k===3?iron:brass);
   const i=start+j*2,next=start+((j+1)%n)*2;
   indices.push(i,i+1,next,next,i+1,next+1);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();
 return g;
}

export class ProjectingSigns{
 private fields=new T.InstancedBufferAttribute(new Float32Array(18*2),2).setUsage(T.DynamicDrawUsage);
 private placement=new T.Matrix4();
 private attempted=false;
 readonly mesh:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
 constructor(){
  const geometry=signGeometry();
  geometry.setAttribute('enamel',this.fields);
  const mat=new T.MeshStandardMaterial({roughness:.41,metalness:.12,vertexColors:true,emissive:0xffffff,emissiveIntensity:0});
  mat.userData.environmentLight='business';mat.userData.nightIntensity=.92;
  mat.userData.preserveEnvironmentEmissiveColor=true;
  mat.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec2 enamel; varying vec2 vBlade;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    vBlade=vec2(step(0.,uv.x),enamel.y);
    vMapUv=(vec2(mod(enamel.x,4.),5.-floor(enamel.x/4.))+uv)/vec2(4.,6.);
   `);
   shader.fragmentShader='varying vec2 vBlade;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
      vec3 printColour=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=mix(vec3(1.),printColour,vBlade.x);
    `)
    .replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance*=vBlade.x*vBlade.y*printColour;
    `);
  };
  mat.customProgramCacheKey=()=> 'tirana-enamel-trade-v2';
  this.mesh=new T.InstancedMesh(geometry,mat,18);
  this.mesh.name='Tirana · two-sided shop signs';
  this.mesh.count=0;this.mesh.visible=false;
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 }
 begin(){this.mesh.count=0;}
 add(m:Mount,parent:T.Matrix4,dist:number,battery:boolean,open?:boolean){
  if(dist>(battery?25:49)||this.mesh.count>=(battery?6:18))return;
  const scale=m.shaded?.78:1;
  const i=this.mesh.count++;
  this.placement.makeScale(scale,scale,scale).setPosition(m.x,m.shaded?2.29:2.51,.313+.39*scale);
  this.mesh.setMatrixAt(i,this.placement.premultiply(parent));
  this.fields.setXY(i,m.slot,open===false?0:1);
 }
 end(){
  const mesh=this.mesh;
  if(mesh.count&&!this.attempted){
   this.attempted=true;
   const map=enamel();
   if(map){mesh.material.map=map;mesh.material.needsUpdate=true;}
  }
  mesh.visible=mesh.count>0&&!!mesh.material.map;
  if(mesh.visible){uploadRetailBatch(mesh,this.fields);mesh.computeBoundingSphere();}
 }
 dispose(){
  this.mesh.removeFromParent();this.mesh.material.map?.dispose();this.mesh.material.dispose();
  this.mesh.geometry.dispose();this.mesh.dispose();
 }
}
