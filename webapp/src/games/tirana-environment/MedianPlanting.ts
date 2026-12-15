import * as T from 'three';
import {segmentDistance} from '../tirana-street-detail/roadDetailCore.mjs';

type Road = {
  name?: string; highway?: string; oneway?: boolean; bridge?: boolean; tunnel?: boolean; layer?: number;
  a: readonly number[]; b: readonly number[]; w: number;
};
type Ribbon = (x:number,z:number,pad:number)=>boolean;
type Panel = {x:number; z:number; width:number; length:number; yaw:number};

// Visual limits in the shared Tirana metre frame. The cross streets themselves
// stay clear, even where two mapped carriageways continue across a junction.
// See docs/tirana-median-planting.md for dated observations and uncertainty.
const reviewed = [[110,156], [218,300], [310,426], [470,496]] as const;

export function hedgePanels(roads: readonly Road[], blocked: Ribbon): Panel[] {
  const local = roads.filter(({a,b,layer,bridge,tunnel}) =>
    !layer && !bridge && !tunnel && Math.max(a[0],b[0]) >= -1328 && Math.min(a[0],b[0]) <= -1150 &&
    Math.max(a[1],b[1]) >= 95 && Math.min(a[1],b[1]) <= 510);
  const sides = local.filter(r => r.name === 'Rruga Muhamet Gjollesha' && r.highway === 'primary' && r.oneway);
  function axis(z:number) {
    // Require one road in each direction at this station. Never grow a
    // median from a name match on a single carriageway.
    let left:number|undefined, right:number|undefined;
    for (const {a,b} of sides) {
      const dz=b[1]-a[1];
      if (!dz || z<Math.min(a[1],b[1]) || z>=Math.max(a[1],b[1])) continue;
      const x=a[0]+(b[0]-a[0])*(z-a[1])/dz;
      if (dz>0) left=x;
      else right=x;
    }
    return left!==undefined && right!==undefined && right>left && right-left<12
      ? (left+right)/2 : undefined;
  }
  const panels: Panel[]=[];
  for (const [start,end] of reviewed) {
    for (let z=start+1;z<end;z+=2) {
      const a=axis(z-1), b=axis(z+1);
      if (a===undefined || b===undefined) continue;
      const x=(a+b)/2, length=Math.hypot(2,b-a);
      if (blocked(x,z,Math.hypot(length,1.42)/2)) continue;
      let half=.71;
      // Measure both lane edges and any joining street/path. End samples
      // also allow a small bend in the paired ways within a 2 m panel.
      for (const road of local) {
        if (Math.min(road.a[1],road.b[1]) > z+road.w/2+2 ||
            Math.max(road.a[1],road.b[1]) < z-road.w/2-2) continue;
        for (let i=0;i<=4;i++) {
          const dist=segmentDistance(a+(b-a)*i/4,z-1+i/2,road.a,road.b);
          half=Math.min(half,dist-road.w/2-.12);
        }
        if (half<.26) break;
      }
      if (half>=.26) panels.push({x,z,width:2*half,length,yaw:Math.atan2(b-a,2)});
    }
  }
  return panels;
}

// Local Z spans one panel. Curbed soil, evergreen core and small folded
// leaf clusters share vertex colours and one opaque material. The fine tips
// use their own near-only batch, without any texture or alpha overdraw.
function hedgeGeometry(tips:boolean) {
  const positions:number[]=[], colors:number[]=[], indices:number[]=[];
  let seed=107;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function vertex(x:number,y:number,z:number,colour:number,light=1) {
    const c=new T.Color(colour).multiplyScalar(light);
    colors.push(c.r,c.g,c.b);
    positions.push(x,y,z);
    return positions.length/3-1;
  }
  if (!tips) {
    const kerb=new T.BoxGeometry(1,.27,1,1,1,8).translate(0,.135,0);
    const p=kerb.getAttribute('position');
    for (let i=0;i<p.count;i++) vertex(p.getX(i),p.getY(i),p.getZ(i),0x88847d,p.getY(i)>.15?1:.64);
    indices.push(...kerb.getIndex()!.array);
    kerb.dispose();
    // Overlap the leafy edges slightly as the curb width tapers.
    // Lift the soil strip clear of the planar cap to avoid z-fighting.
    const cross=[[.425,.284],[.265,.285],[.32,.39],[.345,.66],[.32,.87],[.225,.965],[0,1],
      [-.225,.965],[-.32,.87],[-.345,.66],[-.32,.39],[-.265,.285],[-.425,.284]];
    const stride=cross.length;
    for (let i=0;i<=8;i++) {
      const height=(rnd()-.5)*.067;
      for (let j=0;j<stride;j++) {
        const [x,y]=cross[j],soil=y<.3;
        const v=vertex(x+(soil?0:(rnd()-.5)*.041),y+(soil?0:height),(i/8-.5)*(soil?1:1.014),
          soil?0x362d23:y<.8?0x193823:0x375831,soil?1:.53+rnd()*.56);
        if (i && j) indices.push(v-stride-1,v-stride,v,v-stride-1,v,v-1);
      }
    }
    for (const k of [0,8*stride]) {
      for(let j=1;j<stride-1;j++) indices.push(k,k+j,k+j+1);
    }
  } else {
    for (let i=0;i<720;i++) {
      const z=rnd()*.98-.49,top=rnd()<.31,side=rnd()<.5?-1:1;
      const x=top?(rnd()-.5)*.56:side*(.31+rnd()*.052);
      const y=top?.95+rnd()*.06:.33+rnd()*.56;
      const tint=[0x739353,0x34562c,0x57773a,0x2c422e][i%4];
      const dx=side*(.023+rnd()*.062), dz=(rnd()-.5)*.079;
      const light=.24+y*y;
      const v=vertex(x,y-.025,z,tint,.52*light);
      vertex(x+dx*.8,y+.024,z-.011,tint,light);
      vertex(x+dx,y+.038+rnd()*.05,z+dz,tint,1.1*light);
      vertex(x+dx*.44,y+.02,z+.011,tint,.74*light);
      indices.push(v,v+1,v+2,v,v+2,v+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export class MedianPlanting {
  readonly group=new T.Group();
  private readonly batches:T.InstancedMesh[]=[];
  private readonly panels:Panel[];
  private readonly matrices:T.Matrix4[]=[];
  private lastX=Infinity;
  private lastZ=Infinity;
  private battery=false;
  constructor(roads:readonly Road[], blocked:Ribbon) {
    this.group.name='Tirana:Muhamet-Gjollesha-median';
    this.panels=hedgePanels(roads,blocked);
    if (!this.panels.length) return;
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
    for (const tips of [false,true]) {
      const batch=new T.InstancedMesh(hedgeGeometry(tips),material,this.panels.length);
      batch.name=tips?'Tirana:hedge-leaves':'Tirana:clipped-hedge-and-kerb';
      batch.receiveShadow=true;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.visible=false;
      this.batches.push(batch);
      this.group.add(batch);
    }
    const placement=new T.Object3D();
    for (const {x,z,yaw,width,length} of this.panels) {
      // CityRelief applies the same height field to the road and each vertex.
      placement.position.set(x,0,z);
      placement.rotation.y=yaw+(this.matrices.length%2?Math.PI:0);
      placement.scale.set(width,1,length);
      placement.updateMatrix();
      this.matrices.push(placement.matrix.clone());
    }
  }
  update(viewer:{x:number;z:number},battery=false) {
    if (!this.batches.length) return;
    const {x,z}=viewer;
    if (this.battery===battery && (x-this.lastX)**2+(z-this.lastZ)**2<16) return;
    this.lastX=x;this.lastZ=z;this.battery=battery;
    this.batches.forEach((batch,index)=>{
      let n=0;
      const range=index?(battery?0:16):(battery?80:140);
      for (let i=0;i<this.panels.length;i++) {
        const p=this.panels[i];
        if ((p.x-x)**2+(p.z-z)**2<range*range) batch.setMatrixAt(n++,this.matrices[i]);
      }
      batch.visible=n>0;
      batch.count=n;
      if (n) {
        batch.instanceMatrix.needsUpdate=true;
        batch.computeBoundingSphere();
      }
    });
  }
  dispose() {
    if (!this.batches.length) return;
    this.group.removeFromParent();
    (this.batches[0].material as T.Material).dispose();
    for (const batch of this.batches) {batch.geometry.dispose();batch.dispose();}
    this.group.clear();
    this.batches.length=0;
    this.matrices.length=0;
  }
}
