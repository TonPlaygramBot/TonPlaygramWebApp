import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

// Anchors come only from seats actually drawn this frame, after road and
// track exclusions, pavement height, culling and furniture budgets.
export type PublicSeat = {
  id:number; x:number; y:number; z:number; yaw:number; shelter:boolean;
};
type Point={x:number;z:number};
const limit=8;
const parts=['Waiting','Reading','Coat','ReaderCoat','Clean','Bearded'] as const;
type Part=typeof parts[number];
type Guest=PublicSeat & {slot:number;phase:number;reading:boolean;head:Part;colour:number};
const colours=[0x304e70,0xb5563f,0x354f48,0xb78742,0x63334b,0x455464,0x847761,0x378087];

function disposeSource(source:T.Group){
  const materials=new Set<T.Material>();
  for(const m of source.children)if(m instanceof T.Mesh){
    m.geometry.dispose();
    materials.add(m.material);
  }
  materials.forEach(m=>m.dispose());
}

// Soft contact at deck and bench height even when city shadows are off.
// All seats and shoes share a single transparent batch without a texture.
function contactShadows(){
  const disc=new T.CircleGeometry(1,14).rotateX(-Math.PI/2);
  const rgba=new Float32Array(disc.attributes.position.count*4);
  rgba[3]=.58;
  disc.setAttribute('color',new T.BufferAttribute(rgba,4));
  const ink=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
  const shadows=new T.InstancedMesh(disc,ink,limit*3);
  shadows.name='Seat and shoe contact';
  shadows.frustumCulled=false;
  shadows.count=0;
  return shadows;
}

export class SeatedResidents {
  readonly group=new T.Group();
  private source?:T.Group;
  private shade?:ReturnType<typeof contactShadows>;
  private loading=false;
  private retired=false;
  private readonly batches=new Map<Part,T.InstancedMesh>();
  private readonly guests:Guest[]=[];
  private selected=0;
  private dirty=false;
  private readonly pose=new T.Object3D();
  private readonly tint=new T.Color();
  private last=-Infinity;
  private lastLook=-Infinity;
  private previousX=Infinity;
  private previousZ=Infinity;
  private battery=false;
  private density=-1;
  private reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  hour=12;

  constructor(){
    this.group.name='Tirana · waiting and reading';
  }

  private async load(){
    this.loading=true;
    try{
      const {scene}=await new GLTFLoader().loadAsync('/assets/tirana-streets/population/street-readers.glb');
      if(this.retired||!parts.every(name=>scene.getObjectByName(name) instanceof T.Mesh)){
        disposeSource(scene);
        return;
      }
      this.source=scene;
      this.shade=contactShadows();this.group.add(this.shade);
      for(const name of parts){
        const part=scene.getObjectByName(name) as T.Mesh;
        const mesh=new T.InstancedMesh(part.geometry,part.material,limit);
        mesh.name=name;mesh.count=0;mesh.visible=false;mesh.receiveShadow=true;
        mesh.frustumCulled=false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        this.group.add(mesh);
        this.batches.set(name,mesh);
      }
      this.last=-Infinity;
    }catch{
      // A missing optional population model must leave usable, empty benches.
    }
  }

  private select(anchors:PublicSeat[],viewer:Point){
    const reach=this.battery?26:48,cap=this.battery?3:limit;
    for(const p of anchors){
      if(this.selected>=cap)break;
      if((viewer.x-p.x)**2+(viewer.z-p.z)**2>reach*reach)continue;
      // Stable choices per mapped bench, independent of selection order.
      const h=Math.imul(p.id^(p.id/4294967296),0x9e3779b1)>>>0;
      const rank=p.shelter?h%100:(h>>>16)%100;
      if(rank>=(p.shelter?68:32)*this.density)continue;
      const pair=p.shelter&&rank<20*this.density;
      for(let i=0;i<(pair?2:1)&&this.selected<cap;i++){
        const side=(h&1?1:-1)*(i?-1:1);
        const x=p.shelter?side*.405:side*.07;
        // A pair has one reader and one waiting passenger. Separate the
        // elbows on either side of the central post and keep feet on the slab.
        const variant=(h>>>8)%3;
        const reading=this.density===1&&(pair?i===1:p.shelter?variant===0:variant!==2);
        const prev=this.guests[this.selected++];
        const px=p.x+x*Math.cos(p.yaw),pz=p.z-x*Math.sin(p.yaw),py=p.y+.125;
        if(prev&&prev.id===p.id&&prev.reading===reading&&prev.x===px&&prev.z===pz&&prev.y===py&&prev.yaw===p.yaw)continue;
        this.dirty=true;
        this.guests[this.selected-1]={...p,phase:(h%157)*.04+3.1*i,slot:0,
          x:px,z:pz,y:py,reading,head:((h>>>7)+i)%2?'Clean':'Bearded',
          colour:colours[((h>>>12)+3*i)%colours.length]};
      }
    }
  }

  private put(name:Part,colour?:number){
    const mesh=this.batches.get(name)!;
    mesh.setMatrixAt(mesh.count,this.pose.matrix);
    if(colour!==undefined)mesh.setColorAt(mesh.count,this.tint.setHex(colour));
    return mesh.count++;
  }

  private poseGuests(){
    const shade=this.shade!;
    shade.count=0;
    for(const mesh of this.batches.values())mesh.count=0;
    for(const g of this.guests){
      this.pose.position.set(g.x,g.y,g.z);
      this.pose.rotation.set(0,g.yaw,0);
      this.pose.scale.setScalar(.975);
      this.pose.updateMatrix();
      this.put(g.reading?'Reading':'Waiting');
      this.put(g.reading?'ReaderCoat':'Coat',g.colour);
      g.slot=this.put(g.head);
      const c=Math.cos(g.yaw),s=Math.sin(g.yaw);
      for(const side of [-1,0,1]){
        const x=side*.11,z=side ? .455:.05;
        this.pose.position.set(g.x+x*c+z*s,g.y-(side ? .594:.121),g.z+z*c-x*s);
        this.pose.scale.set(side ? .128:.31,1,side ? .2:.18);
        this.pose.updateMatrix();
        shade.setMatrixAt(shade.count++,this.pose.matrix);
      }
    }
    shade.visible=shade.count>0;shade.instanceMatrix.needsUpdate=true;
    for(const mesh of this.batches.values()){
      mesh.visible=mesh.count>0;
      mesh.castShadow=!this.battery;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }

  private look(seconds:number){
    this.lastLook=seconds;
    this.pose.scale.setScalar(.975);
    for(const g of this.guests){
      const t=seconds*.8+g.phase;
      const turn=g.reading ? .055*Math.sin(2*t):.51*Math.sin(t)*Math.sin(.44*t);
      this.pose.position.set(g.x,g.y+.56*.975,g.z);
      this.pose.rotation.set((g.reading ? .48:.008)+.025*Math.sin(1.4*t),g.yaw+turn,0,'YXZ');
      this.pose.updateMatrix();
      const mesh=this.batches.get(g.head)!;
      mesh.setMatrixAt(g.slot,this.pose.matrix);
      mesh.instanceMatrix.needsUpdate=true;
    }
  }

  update(seconds:number,viewer:Point,battery:boolean,central:PublicSeat[],regional:PublicSeat[],park:PublicSeat[]){
    if(this.retired)return;
    const density=this.hour>=6&&this.hour<21?1:this.hour>=23||this.hour<5?0:.35;
    const refresh=seconds<this.last||seconds-this.last>=.2||battery!==this.battery||density!==this.density||
      Math.abs(viewer.x-this.previousX)>5||Math.abs(viewer.z-this.previousZ)>5;
    if(refresh){
      this.last=seconds;
      this.previousX=viewer.x;this.previousZ=viewer.z;
      this.selected=0;
      this.density=density;
      this.dirty=this.battery!==battery;
      this.battery=battery;
      if(density){
        this.select(central,viewer);this.select(regional,viewer);this.select(park,viewer);
      }
      if(this.guests.length!==this.selected)this.dirty=true;
      this.guests.length=this.selected;
      if(!this.source){
        if(!this.loading&&this.guests.length)void this.load();
        this.guests.length=0;
        return;
      }
      if(this.dirty){
        this.poseGuests();
        this.look(this.reduced?0:seconds);
        return;
      }
    }
    if(!this.reduced&&!battery&&this.guests.length&&(seconds<this.lastLook||seconds-this.lastLook>=1/15))this.look(seconds);
  }

  retire(){
    this.retired=true;
    this.group.visible=false;
  }

  dispose(){
    this.retire();
    for(const mesh of this.batches.values())mesh.dispose();
    this.batches.clear();
    if(this.shade){
      this.shade.dispose();this.shade.geometry.dispose();
      (this.shade.material as T.Material).dispose();
      this.shade=undefined;
    }
    if(this.source)disposeSource(this.source);
    this.source=undefined;
    this.guests.length=0;
    this.group.clear();this.group.removeFromParent();
  }
}
