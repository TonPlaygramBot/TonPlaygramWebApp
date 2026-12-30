import * as T from 'three';
import type {State,Effect} from '../shared/engine.mjs';
import type {Vec3,StreetWorld} from './spatialCore.mjs';
import {bindRoofTankCast} from './shotCore.mjs';

type Housing={group:T.Group};
type Batch=Housing & {readonly roofTankBatch?:T.InstancedMesh};
type Session={state:State;world:StreetWorld};
type Tank={x:number;z:number;bottom:number;top:number;radius:number;faces:number;roof:number};
type Leak={at:number;source:Vec3;nx:number;nz:number;head:number;duration:number;roof:number};
const sides=(n:number)=>Array.from({length:n},(_,i)=>{
  const a=(i+.5)*2*Math.PI/n;
  return {x:Math.sin(a),z:Math.cos(a),scale:Math.cos(Math.PI/n)};
});
const decagon=sides(10),dodecagon=sides(12),up=new T.Vector3(0,1,0);
const tankId=(s:Tank)=>'roof-tank:'+s.x+':'+s.z;
const maxJets=6,segments=12,beads=13;
const remaining=(jet:Leak,time:number)=>Math.max(0,1-(time-jet.at)/jet.duration);

/** Clip against the real 10/12-sided vessel, not the square concrete plinth
 * or an axis-aligned box. Entry through the top stops a shot but no head of
 * water is available above the upper surface. */
function clip(s:Tank,a:Vec3,d:Vec3,max:number){
  const x=a.x-s.x,z=a.z-s.z,r=s.radius;
  if((a.y<s.bottom&&a.y+d.y*max<s.bottom)||(a.y>s.top&&a.y+d.y*max>s.top)||
    Math.abs(x*d.z-z*d.x)>r*Math.hypot(d.x,d.z)+1e-6)return;
  let near=0,far=max,nx=0,ny=0,nz=0;
  if(Math.abs(d.y)>1e-8){
    const rise=d.y>0;
    near=((rise?s.bottom:s.top)-a.y)/d.y;
    far=Math.min(far,((rise?s.top:s.bottom)-a.y)/d.y);
    ny=rise?-1:1;
  }
  for(const side of s.faces===10?decagon:dodecagon){
    const denom=d.x*side.x+d.z*side.z;
    const gap=r*side.scale-x*side.x-z*side.z;
    if(Math.abs(denom)<1e-8){if(gap<0)return;continue;}
    const t=gap/denom;
    if(denom>0)far=Math.min(far,t);
    else if(t>near){near=t;nx=side.x;ny=0;nz=side.z;}
    if(near>far)return;
  }
  if(near<1e-6||near>=max)return;
  return {kind:'roof-tank',objectId:tankId(s),distance:near,
    point:{x:a.x+d.x*near,y:a.y+d.y*near,z:a.z+d.z*near},normal:{x:nx,y:ny,z:nz}};
}

/** Career only. The current weapon trace owns the first hit. The renderer
 * consumes that hit once, without inferring damage from nearby explosions. */
export class RooftopLeaks {
  private session?:Session;
  private release?:()=>void;
  private readonly sites:Tank[]=[];
  private prepared?:T.BufferGeometry;
  private siteCount=0;
  private fresh=false;
  private seen=0;
  private readonly streams=new Map<string,Leak>();
  private readonly levels=new Map<string,number>();
  private mesh?:T.InstancedMesh<T.CylinderGeometry,T.MeshStandardMaterial>;
  private readonly dummy=new T.Object3D();
  private readonly tangent=new T.Vector3();
  constructor(private readonly scene:T.Scene,private readonly apartments:Housing,
    private readonly regional:Batch,private readonly quarter:Batch){}

  private add(x:number,z:number,bottom:number,top:number,radius:number,faces:number,roof:number){
    const s=this.sites[this.siteCount]??={x,z,bottom,top,radius,faces,roof};
    s.x=x;s.z=z;s.bottom=bottom;s.top=top;s.radius=radius;s.faces=faces;s.roof=roof;
    this.siteCount++;
  }
  // Reuse the last rendered batches only when a shot or leak needs them.
  // Instance coordinates already include local buildingGround where needed.
  private faceTankOutward(geometry:T.BufferGeometry){
    // The existing Blender kit has inward-facing tank walls and lids above
    // a correct concrete plinth. Fix only this loaded Career geometry: the
    // first visible surface must coincide with the first weapon contact.
    const p=geometry.getAttribute('position');
    if(geometry.index||!p)return;
    const indices:number[]=[];
    for(let i=0;i<p.count;i+=3){
      const vessel=p.getY(i)>.07&&Math.hypot(p.getX(i),p.getZ(i))<=.56;
      indices.push(i,i+(vessel?2:1),i+(vessel?1:2));
    }
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }
  private readSites(){
    if(this.fresh)return;
    this.fresh=true;
    this.siteCount=0;
    if(this.apartments.group.visible)for(const part of this.apartments.group.children){
      if(!part.visible||!part.userData.roofTanks)continue;
      const y=part.userData.tankBase;
      for(const t of part.userData.roofTanks)this.add(t.x,t.z,y,y+t.height,t.radius,12,y-.22);
    }
    const kit=this.regional.roofTankBatch;
    if(this.regional.group.visible&&kit?.visible)for(let j=0;j<kit.count*16;j+=16){
      // Regional Blender kit: .08 m slab, side wall, then a raised lid.
      const m=kit.instanceMatrix.array,y=m[j+13];
      this.add(m[j+12],m[j+14],y+.08,y+1.225,.55,12,y-.04);
    }
    const batch=this.quarter.roofTankBatch;
    if(this.quarter.group.visible&&batch?.visible)for(let j=0;j<batch.count*16;j+=16){
      const m=batch.instanceMatrix.array,y=m[j+13],h=m[j+5];
      if(h<.2)continue; // separate thin lid
      this.add(m[j+12],m[j+14],y-h/2,y+h/2,Math.hypot(m[j],m[j+2])*.5,10,y-h/2-.03);
    }
  }
  private readonly cast=(a:Vec3,d:Vec3,max:number)=>{
    this.readSites();
    let best;
    for(let i=0;i<this.siteCount;i++){
      const hit=clip(this.sites[i],a,d,max);
      if(hit){best=hit;max=hit.distance;}
    }
    return best;
  };
  private impact(e:Effect){
    if(e.kind!=='hit'||e.hitKind!=='roof-tank'||!e.objectId||e.y==null||e.ny!==0)return;
    this.readSites();
    const id=e.objectId;
    for(let i=0;i<this.siteCount;i++){
      const s=this.sites[i];
      if(Math.abs(e.x-s.x)>.8||Math.abs(e.z-s.z)>.8||tankId(s)!==id)continue;
      const old=this.streams.get(id);
      if(!old&&this.streams.size>=maxJets)return;
      const level=old?old.source.y+old.head*remaining(old,e.at)**2:this.levels.get(id)??s.top;
      const head=level-e.y;
      // The lowest active puncture controls the remaining pressure. Hitting
      // the same opening again cannot refill a tank or restart its timer.
      if(head<=.01||e.y<s.bottom||(old&&e.y>=old.source.y-.01))return;
      this.streams.set(id,{at:e.at,source:{x:e.x,y:e.y,z:e.z},nx:e.nx!,nz:e.nz!,head,
        duration:10*Math.sqrt(head),roof:s.roof});
      this.levels.set(id,e.y);
      return;
    }
  }
  private start(){
    const geometry=new T.CylinderGeometry(1,1,1,6);
    const material=new T.MeshStandardMaterial({color:0xa3d5ee,roughness:.13,metalness:.08,transparent:true,opacity:.78,depthWrite:false});
    const mesh=new T.InstancedMesh(geometry,material,maxJets*(segments+beads));
    mesh.name='Career · rooftop water jets';
    mesh.count=0;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.scene.add(mesh);
    return mesh;
  }
  private draw(j:Leak,now:number,battery:boolean){
    const mesh=this.mesh??=this.start(),p=this.dummy;
    const q=remaining(j,now),age=now-j.at;
    const velocity=Math.sqrt(2*9.81*j.head)*q*.79;
    const flight=Math.sqrt(2*(j.source.y-j.roof)/9.81);
    const span=Math.min(age,flight);
    if(span<=0)return;
    const count=battery?7:segments;
    // Follow a gravity arc. The leading segment must reach the roof before
    // a spray appears there, and narrows as the head of water drops.
    let x=0,y=0;
    for(let i=1;i<=count;i++){
      const t=span*i/count,u=velocity*t,v=-4.905*t*t;
      const r=.018*Math.sqrt(q)*(1-.43*i/count)*(1+.09*Math.sin(age*29-t*42));
      this.tangent.set((u-x)*j.nx,v-y,(u-x)*j.nz);
      p.position.set(j.source.x+(u+x)*.5*j.nx,j.source.y+(v+y)*.5,j.source.z+(u+x)*.5*j.nz);
      p.scale.set(r,this.tangent.length()+r*.46,r);
      p.quaternion.setFromUnitVectors(up,this.tangent.normalize());
      p.updateMatrix();mesh.setMatrixAt(mesh.count++,p.matrix);
      x=u;y=v;
    }
    if(age<flight)return;
    p.quaternion.identity();
    for(let i=0;i<(battery?6:beads);i++){
      const t=((age-flight)*(3.2+(i%4)*.38)+i*.618)%1;
      const r=.014*(1-t)*Math.sqrt(q),angle=i*2.4;
      const spread=(.09+.038*(i%4))*t*q;
      p.position.set(j.source.x+x*j.nx+spread*Math.cos(angle),j.roof+.014+.29*q*t*(1-t),j.source.z+x*j.nz+spread*Math.sin(angle));
      p.scale.set(r,r*1.82,r);
      p.updateMatrix();mesh.setMatrixAt(mesh.count++,p.matrix);
    }
  }
  update(sim?:Session,battery=false){
    this.fresh=false;
    if(this.mesh){this.mesh.visible=false;this.mesh.count=0;}
    if(sim?.state.mode!=='solo')sim=undefined;
    if(sim!==this.session){
      this.release?.();this.release=undefined;
      this.session=sim;
      this.streams.clear();this.levels.clear();
      this.seen=sim?.state.effectSeq??0;
      if(sim)this.release=bindRoofTankCast(sim.world,this.cast);
    }
    if(!sim)return;
    const kit=this.regional.roofTankBatch?.geometry;
    if(kit&&kit!==this.prepared){this.faceTankOutward(kit);this.prepared=kit;}
    const {state}=sim;
    if(this.seen>state.effectSeq){this.seen=0;this.streams.clear();this.levels.clear();}
    if(this.seen<state.effectSeq){
      for(const e of state.effects)if(e.id>this.seen)this.impact(e);
      this.seen=state.effectSeq;
    }
    if(!this.streams.size)return;
    this.readSites();
    for(const [id,j] of this.streams){
      if(state.elapsed>=j.at+j.duration){this.streams.delete(id);continue;}
      for(let i=0;i<this.siteCount;i++){
        const s=this.sites[i];
        if(Math.abs(j.source.x-s.x)<.8&&Math.abs(j.source.z-s.z)<.8&&tankId(s)===id){
          this.draw(j,state.elapsed,battery);
          break;
        }
      }
    }
    if(this.mesh?.count){this.mesh.visible=true;this.mesh.instanceMatrix.needsUpdate=true;}
  }
  dispose(){
    this.update(undefined);
    if(!this.mesh)return;
    this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();
    this.mesh=undefined;
  }
}
