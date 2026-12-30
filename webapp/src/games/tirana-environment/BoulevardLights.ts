import {liftBounds} from './reliefBounds';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bundledFlagUrl } from '../tirana-city-source/InstitutionLayer';
import { groundHeight } from '../tirana-east/terrainCore.mjs';

// Decorative spans over the existing carriageways. Keep the interrupted
// stretches at junctions and the Lana clear. These are art placements in
// city metres, independent of the player's route and the host's calendar.
const rows = [
  132, 160, 190, 246, 274, 302, 330, 358,
  460, 486, 540, 568, 596, 624, 652, 680,
  736, 764, 792, 820, 914, 942, 970
].map(z => {
  const x = 41.85 + (z-270)*.207;
  return {x,y:groundHeight(x,z),z};
});
const angle = Math.atan(.207);
const sag = (x:number) => 9.65 + .006*x*x;
const bulbs = [-8,-4,0,4,8];
const size = (x:number) => !x ? 1.08 : Math.abs(x)===4 ? .58 : .81;
const height = (x:number) => sag(x)-size(x)-(Math.abs(x)===4 ? .88 : .36);

function merge(parts:T.BufferGeometry[]) {
  const geometry=mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

function hardware() {
  const parts:T.BufferGeometry[]=[];
  const cord = Array.from({length:17},(_,i)=>{
    const x=2.25*(i-8);
    return new T.Vector3(x,sag(x),0);
  });
  parts.push(new T.TubeGeometry(new T.CatmullRomCurve3(cord),24,.024,4,false));
  for (const x of bulbs) {
    const top=height(x)+size(x), len=sag(x)-top;
    parts.push(new T.CylinderGeometry(.018,.018,len,4).translate(x,top+len/2,0));
    parts.push(new T.CylinderGeometry(.121,.135,.17,8).translate(x,top+.06,0));
  }
  return merge(parts);
}

function ornaments() {
  const parts:T.BufferGeometry[]=[];
  for (const x of bulbs) {
    const r=size(x), y=height(x);
    for (let j=0;j<4;j++) {
      parts.push(new T.TorusGeometry(r,.026,4,24).rotateY(j*Math.PI/4).translate(x,y,0));
    }
    for (const f of [-.48,.48]) {
      parts.push(new T.TorusGeometry(.877*r,.022,4,18).rotateX(Math.PI/2).translate(x,y+f*r,0));
    }
    // A three-dimensional glowing bead, framed by the white wire sphere.
    parts.push(new T.SphereGeometry(.205*r,10,6).translate(x,y,0));
  }
  return merge(parts);
}

function cloth() {
  // Rotate the existing Albanian flag so its hoist is on the hanging cord.
  // The ripples are modelled in the mesh, with a straight pinned top edge.
  const g = new T.PlaneGeometry(2.94,2.1,14,9);
  const p=g.getAttribute('position'),uv=g.getAttribute('uv');
  for (let i=0;i<p.count;i++) {
    const t=uv.getX(i), u=p.getY(i), x=11.1+u;
    p.setXYZ(i,x+t*.12*Math.cos(t*4+u),sag(x)-2.94*t,t*.19*Math.sin(7*u+t*3));
  }
  g.computeVertexNormals();
  return merge([g,g.clone().rotateY(Math.PI)]);
}

function createBatches() {
  const frame = new T.InstancedMesh(hardware(),
    new T.MeshStandardMaterial({color:0x565964,roughness:.6}),rows.length);
  const globes = new T.InstancedMesh(ornaments(),
    new T.MeshStandardMaterial({color:0xdee1df,emissive:0xffedc8,emissiveIntensity:0,roughness:.45}),rows.length);
  const flags = new T.InstancedMesh(cloth(),new T.MeshStandardMaterial({
    side:T.DoubleSide,roughness:.92,emissive:0xffffff,emissiveIntensity:.17
  }),rows.length);
  flags.visible=false;
  for (const mesh of [frame,globes,flags]) {
    mesh.frustumCulled=false; // Only nearby spans are submitted below.
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;
  }
  return {frame,globes,flags};
}

export class BoulevardLights {
  readonly group = new T.Group();
  private pool?: ReturnType<typeof createBatches>;
  private dead=false;
  private previous=-1;
  private nearby=0;
  private boxes?:T.Box3[];
  private readonly pose = new T.Matrix4();
  private night=0;

  constructor() {
    this.group.name='Dëshmorët e Kombit · Dritat e fundvitit';
    this.group.visible=false;
  }
  get darkness(){return this.night;}
  setNight(night:number) { this.night=night; }
  private init() {
    const pool=this.pool=createBatches();
    this.group.add(pool.frame,pool.globes,pool.flags);
    new T.TextureLoader().load(bundledFlagUrl('AL'),map=>{
      if (this.dead) { map.dispose(); return; }
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=2;
      pool.flags.material.map=pool.flags.material.emissiveMap=map;
      pool.flags.material.needsUpdate=true;
      pool.flags.visible=true;
    });
    return pool;
  }
  update(viewer?:{x:number;z:number},battery=false) {
    if (this.dead || !viewer) return;
    const reach=battery ? 99 : 156;
    let mask=0;
    for (let i=0;i<rows.length;i++) {
      const p=rows[i];
      if ((viewer.x-p.x)**2+(viewer.z-p.z)**2 < reach*reach) mask|=1<<i;
    }
    this.nearby=mask;
    if(mask){
      const pool=this.pool ?? this.init();
      pool.globes.material.emissiveIntensity=.04+2.6*this.night;
    }
    // When Career owns the view, pack only once, after the camera settles.
    if(!this.boxes)this.pack(mask);
  }
  selectView(frustum:T.Frustum){
    if(this.dead||!this.pool)return;
    if(!this.boxes){
      // Keep the complete span if even the tip of a flag or wire is seen.
      // The flag image may still be loading, but the geometry is final.
      const local=new T.Box3();
      for(const {geometry} of [this.pool.frame,this.pool.globes,this.pool.flags]){
        geometry.computeBoundingBox();
        local.union(geometry.boundingBox!);
      }
      this.boxes=rows.map(({x,y,z})=>{
        this.pose.makeRotationY(angle).setPosition(x,y,z);
        return liftBounds(local.clone().applyMatrix4(this.pose).expandByScalar(.05));
      });
    }
    let visible=this.nearby;
    for(let bits=visible;bits;bits&=bits-1){
      const bit=bits&-bits;
      if(!frustum.intersectsBox(this.boxes[31-Math.clz32(bit)]))visible^=bit;
    }
    this.pack(visible);
  }
  private pack(mask:number){
    this.group.visible=mask!==0;
    if(!mask||mask===this.previous)return;
    const pool=this.pool!;
    this.previous=mask;
    const meshes=[pool.frame,pool.globes,pool.flags];
    let n=0;
    for (let i=0;i<rows.length;i++) if (mask & (1<<i)) {
      const {x,y,z}=rows[i];
      this.pose.makeRotationY(angle).setPosition(x,y,z);
      for (const mesh of meshes) mesh.setMatrixAt(n,this.pose);
      n++;
    }
    for (const mesh of meshes) {
      mesh.count=n;
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  retire() { this.dead=true; this.group.visible=false; }
  dispose() {
    this.retire();
    if (this.pool) {
      this.pool.flags.material.map?.dispose();
      for (const mesh of Object.values(this.pool)) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
      this.pool=undefined;
    }
    this.group.clear();
    this.group.removeFromParent();
  }
}
