import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Counter} from './coffeeCounters.mjs';

const cap=8;
const oak=0x995d3b, walnut=0x53342c, brass=0xd7aa67, iron=0x302c2c;
const porcelain=0xfff1ce, lamp=0xffdb86, stripe=0x8a4730;
const greens=[0x337349,0x6f9644,0x789336,0x336140,0x507c30];

// All variants share a two-seat footprint. Coordinates are local to the
// reviewed display pane. Never extend into the right-hand door opening.
export function coffeeGeometry(bakery:boolean) {
  const pieces:T.BufferGeometry[]=[];
  const tint=new T.Color();
  function part(geo:T.BufferGeometry,color:number,x:number,y:number,z:number,roll=0,pitch=0) {
    geo.rotateX(pitch).rotateZ(roll).translate(x,y,z);
    const count=geo.attributes.position.count;
    const rgb=new T.BufferAttribute(new Float32Array(count*3),3);
    const emissive=new T.BufferAttribute(new Float32Array(count),1);
    tint.setHex(color);
    for(let i=0;i<count;i++){
      rgb.setXYZ(i,tint.r,tint.g,tint.b);
      if(color===lamp)emissive.setX(i,1);
    }
    geo.setAttribute('color',rgb);
    geo.setAttribute('counterLight',emissive);
    pieces.push(geo);
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,roll=0)=>
    part(new T.BoxGeometry(w,h,d),color,x,y,z,roll);
  const turned=(x:number,y:number,z:number,a:number,b:number,h:number,color:number,n=10)=>
    part(new T.CylinderGeometry(a,b,h,n),color,x,y,z);
  const oval=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,roll=0,pitch=0)=>
    part(new T.SphereGeometry(1,7,5).scale(w,h,d),color,x,y,z,roll,pitch);

  // Ribbed timber over a recessed plinth, shadow line and rolled brass edge.
  box(0,.42,.467,2.08,1.01,.347,walnut);
  for(let i=-10;i<=10;i++){
    box(i*.096,.455,.655,.086,.925,.056,[oak,0xad7042,0x85502f,0x905332][(i+10)%4]);
  }
  box(0,.935,.51,2.16,.076,.457,walnut);
  box(0,.983,.514,2.18,.035,.449,bakery?0xe3d8b9:oak);
  box(0,.964,.741,2.15,.012,.01,brass);
  box(0,.89,.692,2,.018,.015,lamp);
  for(const side of [-1,1]){
    const x=side*.48;
    // Compact metal bistro stools. Leave open space under the rim.
    for(const u of [-1,1])for(const v of [-1,1]){
      part(new T.CylinderGeometry(.014,.019,.793,6),iron,x+u*.122,.268,1.014+v*.117,u*.095,-v*.088);
    }
    turned(x,.666,1.014,.2,.189,.044,oak,14);
    turned(x,.644,1.014,.187,.187,.017,brass,14);
    turned(x,.702,1.014,.172,.187,.046,bakery?stripe:0x23594c,14);
    part(new T.TorusGeometry(.174,.013,5,12),brass,x,.237,1.014,0,Math.PI/2);
    // Copper downlights hang from the wall, even on a shop without an awning.
    const arm=side*.675;
    box(arm,2.538,.485,.035,.035,.39,iron);
    turned(arm,2.412,.652,.008,.008,.25,iron,6);
    turned(arm,2.28,.652,.034,.034,.075,brass);
    turned(arm,2.185,.652,.046,.167,.134,bakery?stripe:0x193a32,14);
    turned(arm,2.114,.652,.17,.17,.018,brass,14);
    turned(arm,2.098,.652,.149,.143,.018,lamp,14);
    oval(arm,2.083,.652,.066,.043,.066,lamp);

    // Herbs and a few geraniums soften the ends of the service window.
    const pot=side*.91;
    turned(pot,1.108,.51,.112,.08,.216,stripe);
    turned(pot,1.202,.51,.126,.123,.036,0xc37343);
    turned(pot,1.224,.51,.106,.106,.01,walnut);
    for(let j=0;j<13;j++){
      const a=j*2.4, r=.065+.044*(j%3);
      oval(pot+Math.sin(a)*r,1.273+.031*(j%4),.51+Math.cos(a)*r,
        .046,.132,.048,greens[j%5],-.8*Math.sin(a),.8*Math.cos(a));
    }
    for(let j=0;j<4;j++){
      const a=j*2.4;
      oval(pot+.104*Math.sin(a),1.424-.036*(j%2),.51+.117*Math.cos(a),.04,.039,.041,
        j%2?0xd44838:0xffba67);
    }

    if(bakery){
      // Raised pastry stands and individual sugared rolls with scored tops.
      turned(x,1.053,.518,.038,.054,.101,brass);
      turned(x,1.11,.518,.201,.19,.021,porcelain,14);
      for(let k=0;k<3;k++){
        const u=x+.10*Math.sin(2.09*k),v=.518+.1*Math.cos(2.09*k);
        oval(u,1.158,v,.09,.051,.07,k%2?0xc67926:0xecac59);
        box(u,1.206,v,.074,.006,.015,porcelain);
      }
    }else{
      turned(x,1.008,.533,.115,.079,.016,porcelain,14);
      turned(x,1.069,.533,.069,.044,.106,porcelain,14);
      turned(x,1.124,.533,.059,.059,.004,0x492816,14);
      turned(x,1.127,.533,.045,.045,.003,0xc79047,14);
      part(new T.TorusGeometry(.034,.009,5,10),porcelain,x+side*.073,1.066,.533);
      turned(x-side*.189,1.081,.476,.035,.03,.162,0x729c9d);
      turned(x-side*.189,1.167,.476,.037,.036,.008,0xd3eaeb);
    }
  }
  box(0,1.084,.495,.185,.165,.098,0x594834);
  for(let i=-2;i<=2;i++)box(i*.027,1.177,.495,.042,.096,.08,porcelain,-i*.17);
  const result=mergeGeometries(pieces)!;
  pieces.forEach(p=>p.dispose());
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

// Both cups share the geometry's local coordinates. Alpha softens both
// ends of each rising wisp so it disappears before it reaches the lamps.
function steamMaterial(){
  return new T.ShaderMaterial({
    uniforms:{seconds:{value:0}},
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 pos;
      varying float start;
      void main(){
        pos=uv;
        start=mod(instanceMatrix[3].x+instanceMatrix[3].z,6.28);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float seconds;
      varying vec2 pos;
      varying float start;
      void main(){
        float t=start-seconds*2.3;
        float x=pos.x-.50-.16*pos.y*sin(t+pos.y*6.)-.12*pos.y;
        float tail=smoothstep(.0,.1,pos.y)*(1.-smoothstep(.2,.94,pos.y));
        float alpha=tail*(1.-smoothstep(.015,.13+.15*pos.y,abs(x)));
        gl_FragColor=vec4(1.,.95,.84,alpha*(.19+.088*sin(pos.y*9.+t)));
        #include <colorspace_fragment>
      }`
  });
}

// Created on first approach. The two furniture draws and a single wisp draw
// are shared by the whole visible street, including the race presentation.
export class CoffeeCounterLayer {
  readonly group=new T.Group();
  private material=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.09,
    emissive:0xffdb99,emissiveIntensity:0});
  private batches=new Map<boolean,T.InstancedMesh>();
  private wisps?:T.InstancedMesh<T.PlaneGeometry,T.ShaderMaterial>;
  private placed=0;
  private motion=true;
  private transform=new T.Matrix4();
  private dead=false;
  constructor(){
    this.group.name='Tirana · espresso windows';
    this.material.userData.environmentLight='business';
    this.material.userData.nightIntensity=.84;
    this.material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float counterLight; varying float glow;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n glow=counterLight;');
      shader.fragmentShader='varying float glow;\n'+
        shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          totalEmissiveRadiance*=mix(.057,1.,glow);
          totalEmissiveRadiance+=glow*vec3(.53,.31,.088);
        `);
    };
    this.material.customProgramCacheKey=()=>'tirana-espresso-window-v1';
  }
  setNightRetail(){this.material.emissiveIntensity=this.material.userData.nightIntensity;}
  time(seconds:number){
    if(this.wisps)this.wisps.material.uniforms.seconds.value=seconds;
  }
  begin(seconds:number,battery:boolean){
    this.placed=0;
    this.motion=!battery && !(typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    for(const mesh of this.batches.values())mesh.count=0;
    if(this.wisps){
      this.wisps.count=0;
      this.time(seconds);
    }
  }
  add(site:Counter,parent:T.Matrix4,distance:number,battery:boolean){
    if(this.dead||this.placed>=(battery?3:cap)||distance>(battery?26:52))return;
    let batch=this.batches.get(site.bakery);
    if(!batch){
      batch=new T.InstancedMesh(coffeeGeometry(site.bakery),this.material,cap);
      batch.count=0;batch.frustumCulled=false;batch.receiveShadow=true;
      batch.name=site.bakery?'Pastry counter':'Espresso counter';
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.batches.set(site.bakery,batch);
      this.group.add(batch);
    }
    batch.setMatrixAt(batch.count++,this.transform.makeTranslation(site.center,0,0).premultiply(parent));
    this.placed++;
    if(!site.bakery&&distance<18&&this.motion){
      if(!this.wisps){
        this.wisps=new T.InstancedMesh(new T.PlaneGeometry(.204,.34),steamMaterial(),cap*2);
        this.wisps.instanceMatrix.setUsage(T.DynamicDrawUsage);
        this.wisps.count=0;this.wisps.frustumCulled=false;
        this.wisps.name='Coffee steam';
        this.group.add(this.wisps);
      }
      for(const side of [-1,1]){
        this.transform.makeTranslation(site.center+side*.48,1.295,.533).premultiply(parent);
        this.wisps.setMatrixAt(this.wisps.count++,this.transform);
      }
    }
  }
  end(){
    const ready=(mesh:T.InstancedMesh)=>{
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    };
    this.batches.forEach(ready);
    if(this.wisps)ready(this.wisps);
  }
  dispose(){
    if(this.dead)return;
    this.dead=true;
    this.group.removeFromParent();
    this.batches.forEach(mesh=>{mesh.geometry.dispose();mesh.dispose();});
    this.batches.clear();
    this.material.dispose();
    this.wisps?.geometry.dispose();
    this.wisps?.material.dispose();
    this.wisps?.dispose();
    this.wisps=undefined;
    this.group.clear();
  }
}
