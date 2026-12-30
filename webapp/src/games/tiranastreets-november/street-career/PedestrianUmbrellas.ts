import * as T from 'three';
import type {NPC} from '../shared/engine.mjs';
import type {HumanoidAnimation} from './humanoidAnimation.mjs';
import {solveHumanoidLimb} from './humanoidRig.mjs';
import {humanoidPalmPoint,solveHumanoidGrip} from './humanoidHands.mjs';
import {stableActorHash} from './humanRoster.mjs';

export type StreetPrecipitation = {
  rain?:number; snow?:number; hail?:number; gust?:number; windX?:number; windZ?:number;
};

const capacity=12;
const colours=[0x243044,0x913631,0x486d76,0x3d4354,0x6f465f,0xd99648,0x354759];
const up=new T.Vector3(0,1,0);

// Eight tensioned panels with scalloped edges, narrow piping and a reinforced
// ferrule. Grip, stem and canopy share the same material and instance matrix.
function umbrellaGeometry(){
  const vertices:number[]=[],indices:number[]=[],tint:number[]=[];
  let segments=32;
  const ring=(radius:number,y:number,light:number,fold=0)=>{
    for(let i=0;i<segments;i++){
      const azimuth=i*Math.PI*2/segments;
      const sag=fold*Math.sin(Math.PI*(i%4)/4);
      vertices.push((radius-sag)*Math.cos(azimuth),y-.56*sag,(radius-sag)*Math.sin(azimuth));
      const c=light*(fold&&i%4===0 ? .88 : 1);
      tint.push(c,c,c);
    }
  };
  const connect=(base:number)=>{
    for(let i=0;i<5;i++)for(let j=0;j<segments;j++){
      const a=base+i*segments+j,b=base+i*segments+(j+1)%segments;
      indices.push(a,b,a+segments,b,b+segments,a+segments);
    }
  };
  ring(.008,.948,.48);
  ring(.19,.92,1.16,.008);
  ring(.38,.858,1.08,.014);
  ring(.522,.755,.92,.019);
  ring(.578,.665,.77,.036);
  ring(.585,.654,2.45,.036);
  connect(0);
  // Separate shaft to avoid a solid cone under the cover.
  const shaft=vertices.length/3;
  segments=8;
  ring(.002,-.128,.18);
  ring(.022,-.116,.2);
  ring(.02,.082,.24);
  ring(.009,.094,1.65);
  ring(.009,.972,1.7);
  ring(.002,.988,.27);
  connect(shaft);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export class PedestrianUmbrellas {
  private mesh?:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  private readonly tint=new T.Color();
  private readonly handle=new T.Vector3();
  private readonly direction=new T.Vector3();
  private readonly along=new T.Vector3();
  private readonly normal=new T.Vector3();
  private readonly worldYaw=new T.Quaternion();
  private readonly matrix=new T.Matrix4();
  private readonly pivot=new T.Quaternion();
  private readonly scale=new T.Vector3();
  private readonly centers=new Float32Array(capacity*2);
  private limit=0;
  private rain=0;
  private windX=0;
  private windZ=0;
  constructor(private readonly group:T.Group){}

  begin(weather:StreetPrecipitation|undefined,battery:boolean){
    if(this.mesh){this.mesh.count=0;this.mesh.visible=false;}
    this.limit=battery?5:capacity;
    this.rain=weather?Math.max(weather.rain||0,(weather.hail||0)*1.5,(weather.snow||0)*.64):0;
    const gust=.008+.006*(weather?.gust||0);
    this.windX=T.MathUtils.clamp((weather?.windX||0)*gust,-.09,.09);
    this.windZ=T.MathUtils.clamp((weather?.windZ||0)*gust,-.09,.09);
  }

  carry(root:T.Group,groups:HumanoidAnimation['rigs'],n:NPC,time:number,calm:boolean){
    const index=this.mesh?.count??0;
    if(this.rain<.07||index>=this.limit||n.kind!=='civilian'||n.motion!=='walk'||
       n.weapon||n.health<=0||n.downUntil>time||n.role==='plainclothes'||n.role==='dog-walker'||n.role==='visitor'||
       n.behavior==='greet-bus'||(n.anim&&n.anim!=='walk'&&n.anim!=='idle')||
       (n.exitStep&&time-n.exitStep.at<.5))return;
    const seed=stableActorHash(n.id);
    // Individual thresholds avoid a whole street opening at the same instant.
    if(this.rain<.07+(seed%83)*.006)return;
    for(let i=0;i<index*2;i+=2){
      if((this.centers[i]-root.position.x)**2+(this.centers[i+1]-root.position.z)**2<1.26**2)return;
    }
    const primary=groups[0]?.bones;
    if(!primary?.has('righthand'))return;

    // Pose only the occupied arm after the ordinary stride. The animation
    // mixer restores its base pose each step and owns the free arm and feet.
    root.getWorldQuaternion(this.worldYaw);
    const rock=calm?0:Math.sin(time*2.8+(seed%97))*.012;
    root.localToWorld(this.handle.set(-.207,1.17+rock,.257));
    this.direction.set(.141+rock,1,-.122).applyQuaternion(this.worldYaw);
    this.direction.x-=this.windX;
    this.direction.z-=this.windZ;
    this.direction.normalize();
    this.along.set(0,0,1).applyQuaternion(this.worldYaw);
    this.along.addScaledVector(this.direction,-this.direction.dot(this.along)).normalize();
    this.normal.crossVectors(this.direction,this.along).normalize();
    for(const {bones} of groups){
      if(!solveHumanoidGrip(root,bones,'right',this.handle,this.along,this.normal,1))
        solveHumanoidLimb(root,bones,'right',this.handle);
    }
    // Re-measure the displayed palm. Shorter arms may not reach a nominal
    // handle target, and the pedestrian layer can itself be translated.
    humanoidPalmPoint(primary,'right',this.handle);
    // Seat the grip between the fleshy palm surface and the curled fingers.
    // The reference point lies inside the metacarpals on articulated hands.
    if(primary.has('righthandmiddle1'))
      this.handle.addScaledVector(this.along,.025).addScaledVector(this.normal,.028);
    this.group.worldToLocal(this.handle);
    this.direction.transformDirection(this.matrix.copy(this.group.matrixWorld).invert());
    this.pivot.setFromUnitVectors(up,this.direction);
    this.scale.setScalar(root.scale.y);
    this.matrix.compose(this.handle,this.pivot,this.scale);
    if(!this.mesh){
      this.mesh=new T.InstancedMesh(umbrellaGeometry(),
        new T.MeshStandardMaterial({roughness:.47,side:T.DoubleSide,vertexColors:true}),capacity);
      this.mesh.name='Career · rain umbrellas';
      this.mesh.frustumCulled=false;
      this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.mesh.receiveShadow=true;
      this.group.add(this.mesh);
    }
    this.centers[index*2]=root.position.x;
    this.centers[index*2+1]=root.position.z;
    this.mesh.setMatrixAt(index,this.matrix);
    this.mesh.setColorAt(index,this.tint.setHex(colours[(seed>>>9)%colours.length]));
    this.mesh.count=index+1;
  }
  finish(){
    if(!this.mesh?.count)return;
    this.mesh.instanceMatrix.needsUpdate=true;
    this.mesh.instanceColor!.needsUpdate=true;
    this.mesh.visible=true;
  }
  dispose(){
    if(!this.mesh)return;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.mesh=undefined;
  }
}
