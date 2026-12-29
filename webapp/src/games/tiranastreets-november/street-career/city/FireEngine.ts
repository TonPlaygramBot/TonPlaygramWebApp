import * as T from 'three';
import {groundHeight} from '../../../tirana-east/terrainCore.mjs';

export type EnginePose={x:number;z:number;heading:number;spray:number;target?:{x:number;y:number;z:number}};

// Single, shared paint batch for cab, lockers, glazing, stripes and roof rack.
// Built only on first approach. The hose stays in world coordinates.
export class FireEngine {
  private root=new T.Group();
  private body=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.46,metalness:.24}),96);
  private wheels=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,16),new T.MeshStandardMaterial({roughness:.78}),8);
  private lights=new T.Mesh(new T.BoxGeometry(1.45,.14,.3),new T.MeshBasicMaterial({color:0x2386ff}));
  private jet=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({size:.095,color:0xb5eaff,transparent:true,opacity:.72,depthWrite:false}));
  private drops=new T.BufferAttribute(new Float32Array(96*3),3).setUsage(T.DynamicDrawUsage);
  constructor(scene:T.Scene){
    const red=0xb52820,black=0x202229,steel=0xbac0bd,glass=0x183346;
    let n=0,m=0;
    const t=new T.Object3D();
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>{
      t.position.set(x,y,z);t.scale.set(w,h,d);t.rotation.set(0,0,0);t.updateMatrix();
      this.body.setMatrixAt(n,t.matrix);this.body.setColorAt(n++,new T.Color(color));
    };
    box(0,.58,0,1.92,.48,6.65,black);
    box(0,1.69,-2.24,2.31,2.07,2.21,red);
    box(0,2.12,-3.36,2.12,.89,.05,glass);
    box(0,2.12,-3.391,.057,.9,.035,black);
    box(0,.63,-3.34,2.36,.29,.17,steel);
    box(0,1.08,-3.356,1.48,.55,.05,black);
    for(let i=0;i<4;i++)box(0,.9+i*.115,-3.39,1.4,.037,.025,steel);
    box(0,1.68,1.13,2.3,1.89,4.33,red);
    for(const s of [-1,1]){
      box(.95*s,1.02,-3.36,.29,.2,.06,0xffefc3);
      box(s*1.16,2.12,-2.26,.03,.86,1.83,glass);
      box(s*1.19,2.12,-2.1,.05,.91,.08,red);
      box(s*1.166,1.49,-2.24,.027,.13,2.13,0xffef78);
      box(s*1.244,2.1,-3.1,.18,.42,.13,black);
      box(s*1.16,1.09,1.13,.035,.12,4.29,0xffef78);
      for(let j=0;j<3;j++){
        box(s*1.16,1.84,-.32+j*1.44,.035,1.2,1.22,steel);
        for(let k=0;k<5;k++)box(s*1.18,1.38+k*.225,-.32+j*1.44,.017,.024,1.2,0x626a70);
      }
      box(s*.38,2.78,1.15,.065,.085,3.88,steel);
      box(s*.94,1.14,3.315,.24,.23,.07,red);
      for(const z of [-2.03,2.04])for(const hub of [false,true]){
        const r=hub?.248:.51;
        t.position.set(s*(hub?1.172:1),.525,z);t.rotation.z=Math.PI/2;
        t.scale.set(r,hub?.05:.36,r);t.updateMatrix();
        this.wheels.setMatrixAt(m,t.matrix);this.wheels.setColorAt(m++,new T.Color(hub?steel:black));
      }
    }
    for(let i=0;i<10;i++)box(0,2.78,-.58+i*.38,.75,.048,.067,steel);
    box(0,2.83,0,.24,.42,.24,black);
    this.body.count=n;
    this.body.castShadow=this.body.receiveShadow=this.wheels.castShadow=true;
    this.lights.position.set(0,2.81,-2.35);
    this.root.name='Career · zjarrfikëse';
    this.root.add(this.body,this.wheels,this.lights);
    this.jet.geometry.setAttribute('position',this.drops);
    this.jet.frustumCulled=false;
    scene.add(this.root,this.jet);
  }
  update(unit:EnginePose|undefined,time:number,reduced:boolean){
    this.root.visible=!!unit;this.jet.visible=!!unit?.target;
    if(!unit)return;
    const {x,z,heading,target}=unit,y=groundHeight(x,z)+.075;
    this.root.position.set(x,y,z);this.root.rotation.y=heading;
    this.lights.material.color.setHex(reduced||Math.sin(time*9)>0?0x2287ff:0x102669);
    if(!target)return;
    for(let i=0;i<this.drops.count;i++){
      const f=(i/this.drops.count+unit.spray*1.5)%1;
      const r=.025+.24*f*f;
      this.drops.setXYZ(i,x+(target.x-x)*f+r*Math.sin(i*11),
        y+3.04+(target.y-y-3.04)*f+4*f*(1-f)+r*Math.sin(i*3),z+(target.z-z)*f+r*Math.cos(i*11));
    }
    this.drops.needsUpdate=true;
  }
  dispose(){
    this.root.removeFromParent();this.jet.removeFromParent();
    for(const part of [this.body,this.wheels,this.lights,this.jet]){
      part.geometry.dispose();part.material.dispose();
    }
    this.body.dispose();this.wheels.dispose();
  }
}
