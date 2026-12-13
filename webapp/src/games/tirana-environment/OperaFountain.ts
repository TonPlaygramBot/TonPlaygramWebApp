import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import type {WORLD} from '../tiranastreets/shared/world.mjs';

// © OpenStreetMap contributors (ODbL). Pond way 236569957 and fountain
// node 10169960819. Use the existing pond, never a second estimated footprint.
const x=132.18,z=-195.41;
const streams=12,samples=42,level=.25;
type Site = Pick<typeof WORLD,'origin'|'water'>;
export function operaPond(world:Site,blocked?:(x:number,z:number,r:number)=>boolean){
  if(world.origin[0]!==41.3275||world.origin[1]!==19.8188||blocked?.(x,z,7.5))return;
  return world.water.find((p):p is number[][]=>Array.isArray(p)&&p.length>=16&&
    p.every(([u,v])=>Math.abs(Math.hypot(u-x,v-z)-7.41)<.12));
}

/** Stone and water share the original mapped edge. Jet pattern, low coping
 * and water depth are visual interpretations. All points use local metres. */
export class OperaFountain {
  readonly group=new T.Group();
  private readonly jets:T.Points;
  private readonly spray=new T.BufferAttribute(new Float32Array(streams*samples*3),3);
  private last=-Infinity;
  private dead=false;

  constructor(ring:number[][]){
    this.group.name='Tirana:Opera fountain';
    this.group.userData={source:'OSM way 236569957 and node 10169960819',design:'Authored jets and coping'};
    this.group.position.set(x,groundHeight(x,z),z);
    const points=(scale:number)=>ring.map(([u,v])=>new T.Vector2((u-x)*scale,(z-v)*scale));
    const shape=new T.Shape(points(.994));
    shape.holes.push(new T.Path(points(.938)));
    const rim=new T.ExtrudeGeometry(shape,{depth:.3,bevelSize:.03,bevelThickness:.025,bevelSegments:1});
    const stone=new T.Mesh(rim.rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0xb4a896,roughness:.8}));
    const surface=new T.ShapeGeometry(new T.Shape(points(.95))).rotateX(-Math.PI/2).translate(0,level,0);
    const water=new T.Mesh(surface,new T.MeshStandardMaterial({color:0x44797c,roughness:.21,metalness:.12}));
    stone.receiveShadow=water.receiveShadow=true;

    // One line batch for the unbroken jet cores and concentric landing ripples.
    const flow:number[]=[];
    for(let j=0;j<streams;j++){
      const a=j*2*Math.PI/streams,dx=Math.cos(a),dz=Math.sin(a);
      for(let i=0;i<18;i++)for(const t of [i/18,(i+1)/18]){
        const radius=this.radius(j,t);
        flow.push(dx*radius,this.height(j,t),dz*radius);
      }
      for(const r of [.25,.52,.67])for(let i=0;i<20;i++)for(const angle of [i,i+1]){
        const end=this.radius(j,1);
        flow.push(dx*end+Math.cos(angle*Math.PI/10)*r,level+.012,dz*end+Math.sin(angle*Math.PI/10)*r);
      }
    }
    const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(flow,3));
    const cores=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xc4ecee,transparent:true,opacity:.47,depthWrite:false}));
    this.spray.setUsage(T.DynamicDrawUsage);
    const droplets=new T.BufferGeometry().setAttribute('position',this.spray);
    droplets.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),6);
    this.jets=new T.Points(droplets,new T.PointsMaterial({color:0xe2f9ff,size:.097,transparent:true,opacity:.71,depthWrite:false}));
    this.group.add(stone,water,cores,this.jets);
    this.update(0);
  }
  private radius(j:number,t:number){return j%2===0 ? .24+t*1.29 : 4.77-t*1.8;}
  private height(j:number,t:number){return level+.02+4*t*(1-t)*(j%2===0 ? 2.36 : 1.06);}
  update(seconds:number,viewer?:{x:number;z:number},battery=false){
    if(this.dead)return;
    const d=viewer?Math.hypot(viewer.x-x,viewer.z-z):0;
    this.group.visible=d<(battery?115:205);
    this.jets.visible=d<(battery?52:105);
    if(!this.jets.visible||!Number.isFinite(seconds)||(seconds>=this.last&&seconds-this.last<(battery ? .12 : .05)))return;
    this.last=seconds;
    for(let j=0;j<streams;j++){
      const a=j*2*Math.PI/streams,dx=Math.cos(a),dz=Math.sin(a);
      for(let i=0;i<samples;i++){
        const t=((seconds*(j%2===0 ? .66 : .9)+i/samples+.17*j)%1+1)%1;
        const spread=.015+.082*t, radius=this.radius(j,t), twist=.8*j+i*2.4;
        this.spray.setXYZ(j*samples+i,dx*radius+spread*Math.cos(twist),this.height(j,t),dz*radius+spread*Math.sin(twist));
      }
    }
    this.spray.needsUpdate=true;
  }
  dispose(){
    if(this.dead)return;
    this.dead=true;
    this.group.removeFromParent();
    this.group.traverse(o=>{
      if(o instanceof T.Mesh||o instanceof T.LineSegments||o instanceof T.Points){
        o.geometry.dispose();(o.material as T.Material).dispose();
      }
    });
    this.group.clear();
  }
}
